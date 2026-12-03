import { supabase } from '@/lib/supabase/client'
import { translateError } from '@/lib/platform-errors'
import { triggerPlatformSync } from '@/services/platform-sync'

export interface SyncErrorDetail {
  id: string
  acao: string
  status: string
  mensagem: string | null
  metadata: any
  created_at: string | null
  platform: string | null
  translatedMessage: string
  translatedAction: string
}

export interface PublicacaoErrorDetail {
  id: string
  platform: string
  status: string | null
  erro_msg: string | null
  updated_at: string | null
  translatedMessage: string
  translatedAction: string
}

export interface ReviewVehicle {
  id: string
  marca: string
  modelo: string
  versao: string | null
  ano_modelo: number | null
  placa: string | null
  preco_venda: number | null
  fotos: string[] | null
  status: string | null
  requires_review: boolean | null
  em_preparacao: boolean | null
  ml_listing_type: string | null
  syncErrors: SyncErrorDetail[]
  publicacaoErrors: PublicacaoErrorDetail[]
}

const VEHICLE_FIELDS =
  'id, marca, modelo, versao, ano_modelo, placa, preco_venda, fotos, status, requires_review, em_preparacao, ml_listing_type'

// 02/12/2026: a Revisão mostrava todo erro que o carro já teve, sem data —
// inclusive de carro vendido (achado real: Compass FAR1F97 vendido aparecia
// com "sem mapeamento NaPista" de 31/10, já resolvido). Agora:
// - carro vendido/devolvido/excluído não entra;
// - erro de sync_log só conta se for mais novo que o último sucesso do mesmo
//   carro na mesma plataforma;
// - erro gravado em estoque_publicacoes só conta se a publicação não estiver
//   resolvida (publicado/despublicado/cancelado).
const STATUS_FORA_DA_REVISAO = ['vendido', 'devolvido', 'excluido']
const STATUS_PUBLICACAO_RESOLVIDA = ['publicado', 'despublicado', 'cancelado']
// O sync_log tem as duas grafias gravadas por functions diferentes.
const STATUS_LOG_SUCESSO = ['success', 'sucesso']
const STATUS_LOG_ERRO = ['erro', 'error']

export async function fetchReviewVehicles(): Promise<ReviewVehicle[]> {
  const { data: reviewVehicles } = await supabase
    .from('veiculos')
    .select(VEHICLE_FIELDS)
    .or('requires_review.eq.true,em_preparacao.eq.true')
    .not('status', 'in', `(${STATUS_FORA_DA_REVISAO.join(',')})`)
    .limit(30)

  const { data: syncErrorLogs } = await supabase
    .from('sync_log')
    .select('veiculo_id')
    .in('status', STATUS_LOG_ERRO)
    .not('veiculo_id', 'is', null)

  const syncErrorIds = [
    ...new Set((syncErrorLogs || []).map((l) => l.veiculo_id).filter(Boolean) as string[]),
  ]
  const reviewIds = new Set((reviewVehicles || []).map((v) => v.id))
  const candidateIds = [...new Set([...reviewIds, ...syncErrorIds])]

  if (candidateIds.length === 0) return []

  // Erros e sucessos juntos, do mais novo para o mais antigo: ao achar o
  // sucesso mais recente de um carro+plataforma, tudo que vem depois (mais
  // antigo) já foi resolvido.
  const { data: syncLogs } = await supabase
    .from('sync_log')
    .select(
      'id, veiculo_id, plataforma_id, acao, status, mensagem, metadata, created_at, plataformas(slug)',
    )
    .in('veiculo_id', candidateIds)
    .in('status', [...STATUS_LOG_ERRO, 'warning', ...STATUS_LOG_SUCESSO])
    .order('created_at', { ascending: false })

  const resolvidos = new Set<string>()
  const currentSyncLogs = (syncLogs || []).filter((log) => {
    if (!log.veiculo_id) return false
    const par = `${log.veiculo_id}-${log.plataforma_id ?? 'sem-plataforma'}`
    if (STATUS_LOG_SUCESSO.includes(log.status)) {
      resolvidos.add(par)
      return false
    }
    return !resolvidos.has(par)
  })

  const { data: pubErrorsRaw } = await supabase
    .from('estoque_publicacoes')
    .select('id, veiculo_id, platform, status, erro_msg, updated_at')
    .in('veiculo_id', candidateIds)
    .not('erro_msg', 'is', null)
    .neq('erro_msg', '')
  const pubErrors = (pubErrorsRaw || []).filter(
    (p) => !STATUS_PUBLICACAO_RESOLVIDA.includes(p.status || ''),
  )

  const idsComErroAtual = new Set([
    ...currentSyncLogs.map((l) => l.veiculo_id as string),
    ...pubErrors.map((p) => p.veiculo_id),
  ])
  const allIds = candidateIds.filter((id) => reviewIds.has(id) || idsComErroAtual.has(id))
  if (allIds.length === 0) return []

  const { data: vehicles } = await supabase
    .from('veiculos')
    .select(VEHICLE_FIELDS)
    .in('id', allIds)
    .not('status', 'in', `(${STATUS_FORA_DA_REVISAO.join(',')})`)
    .order('updated_at', { ascending: false })
    .limit(50)

  if (!vehicles || vehicles.length === 0) return []

  const syncMap: Record<string, SyncErrorDetail[]> = {}
  const seenSyncErrors = new Set<string>()
  for (const log of currentSyncLogs) {
    if (!log.veiculo_id) continue
    const dedupKey = `${log.veiculo_id}-${log.mensagem}`
    if (seenSyncErrors.has(dedupKey)) continue
    seenSyncErrors.add(dedupKey)
    if (!syncMap[log.veiculo_id]) syncMap[log.veiculo_id] = []
    const translated = translateError(log.mensagem || '')
    syncMap[log.veiculo_id].push({
      id: log.id,
      acao: log.acao,
      status: log.status,
      mensagem: log.mensagem,
      metadata: log.metadata,
      created_at: log.created_at,
      platform: (log as any).plataformas?.slug || null,
      translatedMessage: translated.message,
      translatedAction: translated.action,
    })
  }

  const pubMap: Record<string, PublicacaoErrorDetail[]> = {}
  const seenPubErrors = new Set<string>()
  for (const pub of pubErrors) {
    const dedupKey = `${pub.veiculo_id}-${pub.erro_msg}`
    if (seenPubErrors.has(dedupKey)) continue
    seenPubErrors.add(dedupKey)
    if (!pubMap[pub.veiculo_id]) pubMap[pub.veiculo_id] = []
    const translated = translateError(pub.erro_msg || '')
    pubMap[pub.veiculo_id].push({
      id: pub.id,
      platform: pub.platform,
      status: pub.status,
      erro_msg: pub.erro_msg,
      updated_at: pub.updated_at,
      translatedMessage: translated.message,
      translatedAction: translated.action,
    })
  }

  return vehicles.map((v) => ({
    ...v,
    fotos: Array.isArray(v.fotos) ? v.fotos : [],
    syncErrors: syncMap[v.id] || [],
    publicacaoErrors: pubMap[v.id] || [],
  }))
}

// Corrigido em 12/08/2026: antes disparava sempre 'ml-sync', mesmo pra erro
// de Webmotors — agora roteia pra function certa por plataforma. Sem
// plataforma informada (chamada antiga), mantém o comportamento anterior
// (Mercado Livre) pra não quebrar quem ainda não passa o parâmetro.
export async function manualResync(
  veiculoId: string,
  platform: string = 'mercadolivre',
): Promise<{ success: boolean; error?: string }> {
  const result = await triggerPlatformSync(platform, veiculoId)
  if (!result.success) return { success: false, error: result.error }
  return { success: true }
}
