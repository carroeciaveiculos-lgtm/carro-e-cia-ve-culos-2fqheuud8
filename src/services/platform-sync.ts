import { supabase } from '@/lib/supabase/client'
import { getTiersForPlatform } from '@/lib/platform-tiers'

// Generaliza o que já existia só pra Webmotors em src/services/wm-sync.ts —
// usado pelo painel por plataforma em acordeão (PlatformSyncPanel) e pelo
// reprocessamento corrigido em portal-review.ts (12/08/2026).

export interface PlatformSyncDashboardData {
  total_published: number
  sync_errors_7d: number
  pending_syncs: number
  leads_7d: number
}

export interface PlatformVehicleRow {
  id: string
  veiculo_id: string
  status: string | null
  post_id: string | null
  erro_msg: string | null
  updated_at: string | null
  veiculos: {
    marca: string | null
    modelo: string | null
    ano_modelo: number | null
    fotos: string[] | null
    placa: string | null
  } | null
}

export interface PlatformSyncLog {
  id: string
  acao: string
  status: string
  mensagem: string | null
  created_at: string | null
  veiculo_id: string | null
}

export interface PlatformSyncResult {
  success: boolean
  processed?: number
  error?: string
  isNetworkError?: boolean
}

// Cada plataforma real tem sua própria function de sincronização e sua
// própria fila — Webmotors e NaPista usam estoque_publicacoes, Mercado
// Livre usa ml_listings (schema diferente, sem coluna de erro por linha; os
// erros de ML só existem em sync_log). OLX/iCarros não têm function nem
// fila real ainda — não entram aqui.
// Corrigido 25/08/2026 (achado real, pedido da Adriana): o comentário aqui
// dizia que o NaPista também não tinha function real — errado, o
// `napista-sync` já existe e publica de verdade (24/25 veículos ativos já
// estavam no ar por lá) — só nunca tinha sido ligado a este mapa, então
// tentar sincronizar um veículo específico do NaPista por aqui sempre
// caía no erro genérico "Sem sincronização real configurada".
const SYNC_FUNCTION_BY_PLATFORM: Record<string, string> = {
  webmotors: 'wm-sync',
  mercadolivre: 'sync-plataforma',
  napista: 'napista-sync',
}

const MAX_RETRIES = 2
const RETRY_DELAY_MS = 1500

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function triggerPlatformSync(
  platform: string,
  veiculoId?: string,
): Promise<PlatformSyncResult> {
  const fn = SYNC_FUNCTION_BY_PLATFORM[platform]
  if (!fn) {
    return { success: false, error: `Sem sincronização real configurada para "${platform}" ainda.` }
  }
  // sync-plataforma (Mercado Livre) só sincroniza 1 veículo por vez e exige
  // veiculo_id + platform no corpo — sem veiculoId aqui não tem o que fazer
  // (não existe endpoint de "sincronizar tudo" pra essa plataforma; o botão
  // que precisava disso foi ajustado em PlatformSyncPanel.tsx pra sincronizar
  // veículo a veículo em vez de chamar isso sem id).
  if (platform === 'mercadolivre' && !veiculoId) {
    return {
      success: false,
      error: 'Sincronização em massa não existe pro Mercado Livre — sincronize veículo a veículo.',
    }
  }

  let lastError = ''
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const body =
        platform === 'mercadolivre'
          ? { veiculo_id: veiculoId, platform: 'mercadolivre', action: 'publish' }
          : veiculoId
            ? { veiculo_id: veiculoId }
            : {}
      const { data, error } = await supabase.functions.invoke(fn, { body })
      if (error) {
        const errMsg = error.message || `Failed to sync with ${platform}.`
        if (
          attempt < MAX_RETRIES &&
          (errMsg.includes('Failed to fetch') || errMsg.includes('Network error'))
        ) {
          lastError = errMsg
          await sleep(RETRY_DELAY_MS * (attempt + 1))
          continue
        }
        return {
          success: false,
          error: errMsg,
          isNetworkError: errMsg.includes('Failed to fetch') || errMsg.includes('Network error'),
        }
      }
      // sync-plataforma (ML) responde {success, message} pra 1 veículo, sem
      // "results" — trata separado de wm-sync (que processa em lote).
      if (platform === 'mercadolivre') {
        if (!data?.success)
          return { success: false, error: data?.message || `Falha ao sincronizar com ${platform}` }
        return { success: true, processed: 1 }
      }
      if (data && data.error) return { success: false, error: data.error }
      const results: Array<{ status?: string; error?: string }> = Array.isArray(data?.results)
        ? data.results
        : []
      const falhas = results.filter((r) => r.status === 'error')
      if (falhas.length > 0) {
        return {
          success: false,
          processed: data?.processed ?? 0,
          error:
            falhas
              .map((r) => r.error)
              .filter(Boolean)
              .join(' | ') || `Falha ao sincronizar com ${platform}`,
        }
      }
      return { success: true, processed: data?.processed ?? 0 }
    } catch (err: any) {
      const errMsg = err?.message || `Failed to sync with ${platform}.`
      lastError = errMsg
      const isNetwork =
        errMsg.includes('Failed to fetch') ||
        errMsg.includes('Network error') ||
        err?.name === 'TypeError'
      if (attempt < MAX_RETRIES && isNetwork) {
        await sleep(RETRY_DELAY_MS * (attempt + 1))
        continue
      }
      return { success: false, error: errMsg, isNetworkError: isNetwork }
    }
  }
  return { success: false, error: lastError, isNetworkError: true }
}

export async function getPlatformSyncDashboard(
  platform: string,
): Promise<PlatformSyncDashboardData> {
  const { data, error } = await supabase.rpc('get_platform_sync_dashboard', {
    p_platform: platform,
  })
  if (error) throw error
  return data as PlatformSyncDashboardData
}

export async function getPlatformVehicles(
  platform: string,
  limit = 20,
): Promise<PlatformVehicleRow[]> {
  if (platform === 'mercadolivre') {
    const { data, error } = await supabase
      .from('ml_listings')
      .select(
        `id, veiculo_id, status, ml_item_id, last_synced_at, motivo_ml, encerrado_em, veiculos(marca, modelo, ano_modelo, fotos, placa)`,
      )
      .order('last_synced_at', { ascending: false, nullsFirst: false })
      .limit(limit)
    if (error) throw error
    return ((data || []) as any[]).map((row) => ({
      id: row.id,
      veiculo_id: row.veiculo_id,
      status: row.status,
      post_id: row.ml_item_id,
      // Motivo gravado pela conferência diária (ml-conferir-anuncios). Só vale enquanto o anúncio
      // está fora do ar: depois de republicar, o texto antigo fica até a próxima conferência.
      erro_msg: ['closed', 'paused', 'error'].includes(row.status) ? row.motivo_ml : null,
      updated_at: row.last_synced_at,
      veiculos: row.veiculos,
    }))
  }
  const { data, error } = await supabase
    .from('estoque_publicacoes')
    .select(
      `id, veiculo_id, status, post_id, erro_msg, updated_at, veiculos(marca, modelo, ano_modelo, fotos, placa)`,
    )
    .eq('platform', platform)
    .order('updated_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data || []) as unknown as PlatformVehicleRow[]
}

export interface WMModalidadeQuota {
  codigo_wm: string
  descricao: string | null
  quantidade_total: number | null
  quantidade_usados: number | null
  atualizado_em: string | null
}

// Cota de anúncios SIMULTÂNEOS por modalidade contratada na Webmotors — não é
// limite de estoque, é quanto pode ficar ativo ao mesmo tempo (pedido da
// Adriana, 13/08/2026). Atualizado automaticamente a cada rodada do wm-sync,
// ou manualmente via wm-catalog-fetch (catalogo=modalidade).
export async function getWMModalidadesQuota(): Promise<WMModalidadeQuota[]> {
  const { data, error } = await supabase
    .from('wm_modalidades')
    .select('codigo_wm, descricao, quantidade_total, quantidade_usados, atualizado_em')
    .not('quantidade_total', 'is', null)
    .order('descricao')
  if (error) throw error
  return data || []
}

export interface ContadorModalidade {
  plataforma: string
  modalidade: string
  quantidade: number
}

// Pedido da Adriana 28/08/2026: contador de veiculos publicados por
// modalidade em TODAS as plataformas (antes so existia pra Webmotors, via
// getWMModalidadesQuota -- essa e' cota real CONTRATADA, vinda da API).
// Calculado ao vivo direto do nosso proprio banco pras demais plataformas
// (nao ha cota externa pra consultar) -- por isso nao precisa de
// cache/cron: sempre reflete o estado atual, sem risco de ficar
// desatualizado como aconteceu com wm_modalidades (achado do dia).
export async function getContadoresModalidadeTodasPlataformas(): Promise<ContadorModalidade[]> {
  const resultado: ContadorModalidade[] = []

  const wmQuota = await getWMModalidadesQuota()
  for (const q of wmQuota) {
    resultado.push({
      plataforma: 'Webmotors',
      modalidade: q.descricao || q.codigo_wm,
      quantidade: q.quantidade_usados ?? 0,
    })
  }

  const { data: mlRows } = await supabase
    .from('veiculos')
    .select('ml_listing_type')
    .eq('status', 'disponivel')
    .eq('publicado_mercadolivre', true)
  for (const tier of getTiersForPlatform('mercadolivre')) {
    resultado.push({
      plataforma: 'Mercado Livre',
      modalidade: tier.label,
      quantidade: (mlRows || []).filter((v) => v.ml_listing_type === tier.value).length,
    })
  }

  // Corrigido 10/09/2026: antes filtrava por `veiculos.publicado_napista`/
  // `publicado_olx` (flag que pode divergir do status real — achado um
  // caso concreto, Audi A3 placa PQE7D92, publicado de verdade na NaPista
  // mas com a flag em false). Agora usa `get_veiculos_publicados_plataforma`,
  // que pega só a linha mais recente por veículo em `estoque_publicacoes`
  // (a tabela acumula uma linha por evento de sync, sem dedup).
  //
  // 22/12/2026: a OLX saiu daqui. A olx-sync grava em `olx_anuncios`, nunca em
  // `estoque_publicacoes`, então a OLX aparecia sempre zerada (com 22 anúncios
  // no ar). O número dela agora vem da própria OLX: ver getUsoPlanoOlx.
  const outrasPlataformas: Array<[string, string]> = [['napista', 'NaPista']]
  for (const [slug, label] of outrasPlataformas) {
    const { data: rows } = await supabase.rpc('get_veiculos_publicados_plataforma', {
      p_platform: slug,
    })
    const tiers = getTiersForPlatform(slug)
    for (const tier of tiers) {
      resultado.push({
        plataforma: label,
        modalidade: tier.label,
        quantidade: (rows || []).filter((v) => v.tier === tier.value).length,
      })
    }
    const semModalidade = (rows || []).filter((v) => !v.tier).length
    if (semModalidade > 0) {
      resultado.push({ plataforma: label, modalidade: 'Não definida', quantidade: semModalidade })
    }
  }

  return resultado
}

export interface UsoPlano {
  usados: number | null
  limite: number
}

export interface UsoPlanoOlx {
  basico: UsoPlano
  destaqueOuro: UsoPlano
}

// Limites do plano da loja (Plus Empresa, confirmados pela Adriana em 22/12/2026).
// Só valem quando a OLX não devolve o total; com o total dela, vale o dela.
const LIMITE_OLX_BASICO = 30
const LIMITE_OLX_DESTAQUE_OURO = 6

function lerUsoPlano(saldo: unknown, limitePadrao: number): UsoPlano {
  const s = (saldo ?? {}) as { performed?: unknown; total?: unknown }
  return {
    usados: typeof s.performed === 'number' ? s.performed : null,
    limite: typeof s.total === 'number' && s.total > 0 ? s.total : limitePadrao,
  }
}

// Uso do plano lido na hora na OLX (GET /balance, pela ação `saldo` da olx-sync, que
// só lê). Os destaques vêm como `bumps.plan`; o painel da OLX chama de "Destaque Ouro"
// (ver docs/olx-auditoria-documentacao.md, seção 2.6). `usados: null` = a OLX não
// informou: a tela não pode mostrar 0 nesse caso.
export async function getUsoPlanoOlx(): Promise<{
  data: UsoPlanoOlx | null
  error: string | null
}> {
  const { data, error } = await supabase.functions.invoke('olx-sync', {
    body: { action: 'saldo' },
  })
  if (error) {
    // 403 (nível sem acesso) e 409 (não conectada) trazem o texto em português no corpo.
    const contexto = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context
    const corpo = await contexto?.json?.().catch(() => null)
    return { data: null, error: corpo?.error || 'Não consegui consultar a OLX agora.' }
  }
  if (data?.reconectar)
    return { data: null, error: 'O acesso à OLX venceu. Reconecte a OLX nesta tela.' }
  if (!data || data.erro || !data.anuncios)
    return { data: null, error: 'A OLX não informou o uso do plano agora.' }
  return {
    data: {
      basico: lerUsoPlano(data.anuncios, LIMITE_OLX_BASICO),
      destaqueOuro: lerUsoPlano(data.destaques?.plan, LIMITE_OLX_DESTAQUE_OURO),
    },
    error: null,
  }
}

export async function getPlatformSyncLogs(
  platform: string,
  limit = 20,
): Promise<PlatformSyncLog[]> {
  const { data: plat } = await supabase
    .from('plataformas')
    .select('id')
    .eq('slug', platform)
    .maybeSingle()
  if (!plat) return []
  const { data, error } = await supabase
    .from('sync_log')
    .select('id, acao, status, mensagem, created_at, veiculo_id')
    .eq('plataforma_id', plat.id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}
