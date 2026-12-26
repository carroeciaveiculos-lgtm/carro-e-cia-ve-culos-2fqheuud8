import { supabase } from '@/lib/supabase/client'
import { buscarTodasAsPaginas } from '@/services/leads'

// Monitoramento de Campanhas (18/12/2026; Google Ads desde 20/12). Lê as tabelas que a function
// ads-monitoramento-sync preenche todo dia (só números das plataformas, nenhum dado de cliente) e conta os leads do CRM por
// anúncio (leads.utm_campaign = id do anúncio, gravado pelo receive-leads no clique para WhatsApp).
// As tabelas ainda não estão nos tipos gerados, por isso o `as any`.

export type PlataformaAds = 'meta' | 'google'

export interface CriativoAds {
  plataforma: PlataformaAds
  anuncio_id: string
  nome: string | null
  campanha_id: string | null
  campanha_nome: string | null
  conjunto_nome: string | null
  formato: 'imagem' | 'carrossel' | 'video' | 'outro' | null
  titulo: string | null
  texto: string | null
  imagem_url: string | null
  status: string | null
}

export interface DesempenhoDiario {
  anuncio_id: string
  data: string
  gasto: number
  impressoes: number
  alcance: number
  cliques: number
  conversas: number
}

export interface PublicoDiario {
  data: string
  dimensao: 'idade_sexo' | 'posicionamento'
  chave: string
  gasto: number
  impressoes: number
  cliques: number
  conversas: number
}

const db = supabase as any

export const getCriativosAds = async (plataforma: PlataformaAds) => {
  const { data, error } = await db
    .from('ads_criativos')
    .select(
      'plataforma, anuncio_id, nome, campanha_id, campanha_nome, conjunto_nome, formato, titulo, texto, imagem_url, status',
    )
    .eq('plataforma', plataforma)
  return { data: (data ?? null) as CriativoAds[] | null, error }
}

export const getDesempenhoAds = async (plataforma: PlataformaAds, desde: string, ate: string) =>
  buscarTodasAsPaginas<DesempenhoDiario>(() =>
    db
      .from('ads_desempenho_diario')
      .select('anuncio_id, data, gasto, impressoes, alcance, cliques, conversas')
      .eq('plataforma', plataforma)
      .gte('data', desde)
      .lte('data', ate)
      .order('data')
      .order('id'),
  )

export const getPublicoAds = async (plataforma: PlataformaAds, desde: string, ate: string) =>
  buscarTodasAsPaginas<PublicoDiario>(() =>
    db
      .from('ads_publico_diario')
      .select('data, dimensao, chave, gasto, impressoes, cliques, conversas')
      .eq('plataforma', plataforma)
      .gte('data', desde)
      .lte('data', ate)
      .order('data')
      .order('id'),
  )

// Data/hora da última coleta (maior atualizado_em) da plataforma.
export const getUltimaColetaAds = async (plataforma: PlataformaAds) => {
  const { data, error } = await db
    .from('ads_desempenho_diario')
    .select('atualizado_em')
    .eq('plataforma', plataforma)
    .order('atualizado_em', { ascending: false })
    .limit(1)
    .maybeSingle()
  return { data: (data?.atualizado_em as string | undefined) ?? null, error }
}

// Quantos leads do CRM vieram de cada anúncio no período. Lê só o id do anúncio e a data,
// nenhum dado do cliente.
export const getLeadsPorAnuncio = async (ids: string[], desdeISO: string, ateISO: string) => {
  if (!ids.length) return { data: {} as Record<string, number>, error: null }
  const { data, error } = await buscarTodasAsPaginas<{ utm_campaign: string | null }>(() =>
    db
      .from('leads')
      .select('utm_campaign')
      .in('utm_campaign', ids)
      .gte('created_at', desdeISO)
      .lt('created_at', ateISO)
      .order('id'),
  )
  const contagem: Record<string, number> = {}
  for (const l of data ?? []) {
    if (l.utm_campaign) contagem[l.utm_campaign] = (contagem[l.utm_campaign] ?? 0) + 1
  }
  return { data: contagem, error }
}

// 23/12/2026 (etapa 1 da Central de Campanhas): saldo da conta da Meta, lido na hora pela function
// ads-saldo (só leitura; o limite e o saldo só mudam no Gerenciador de Anúncios).
export interface SaldoMeta {
  limite: number | null
  gasto_acumulado: number
  restante_limite: number | null
  saldo_pre_pago: number | null
  disponivel: number | null
  orcamento_diario: number
  dias_restantes: number | null
  alerta: boolean
  conta_ativa: boolean
}

export const getSaldoMeta = async () => {
  const { data, error } = await supabase.functions.invoke('ads-saldo', { body: {} })
  if (error || !data?.ok) {
    return { data: null, error: error ?? new Error(data?.error ?? 'Falha ao ler o saldo') }
  }
  return {
    data: {
      conta: String(data.conta),
      lido_em: String(data.lido_em),
      saldo: data.saldo as SaldoMeta,
    },
    error: null,
  }
}
