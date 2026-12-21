import { supabase } from '@/lib/supabase/client'
import { buscarTodasAsPaginas } from '@/services/leads'
import {
  STATUS_SYNC_AVISO,
  STATUS_SYNC_ERRO,
  STATUS_SYNC_OK,
  type LeadDashboard,
  type VeiculoDashboard,
} from '@/lib/dashboard-metricas'

// Consultas da tela inicial do painel (/admin). Só leitura. Devolvem
// { data, error } como os demais services; quem chama trata o erro.

/**
 * Só as colunas usadas nos números: nenhum nome, telefone ou e-mail de cliente.
 * A data da venda vem da tabela `vendas`; sem registro lá, a tela aproxima pela última atualização.
 */
export const getLeadsParaDashboard = async () => {
  const [leads, vendas] = await Promise.all([
    buscarTodasAsPaginas<LeadDashboard & { id: string }>(() =>
      supabase
        .from('leads')
        .select('id, status, origem, source, motivo_perda, created_at, updated_at')
        .order('id'),
    ),
    buscarTodasAsPaginas<{ lead_id: string; data_venda: string }>(() =>
      supabase
        .from('vendas')
        .select('lead_id, data_venda')
        .is('cancelada_em', null)
        .not('lead_id', 'is', null)
        .order('id'),
    ),
  ])
  // Sem as vendas, a tela continua com a data aproximada em vez de ficar sem números.
  if (leads.error) return { data: null, error: leads.error }
  const dataPorLead = new Map((vendas.data || []).map((v) => [v.lead_id, v.data_venda]))
  return {
    data: (leads.data || []).map((l) => ({ ...l, data_venda: dataPorLead.get(l.id) ?? null })),
    error: null,
  }
}

export const getVeiculosParaDashboard = async () => {
  const { data, error } = await supabase
    .from('veiculos')
    .select('status, fotos, created_at, entrada_estoque_em, data_venda')
    .in('status', ['disponivel', 'vendido'])
  return { data: (data as VeiculoDashboard[] | null) ?? null, error }
}

export const getPaginasPublicadas = async () => {
  const [pages, articles, lps] = await Promise.all([
    supabase
      .from('pages')
      .select('id', { count: 'exact', head: true })
      .eq('status_publicacao', 'Publicado'),
    supabase
      .from('articles')
      .select('id', { count: 'exact', head: true })
      .eq('status_publicacao', 'Publicado'),
    supabase
      .from('landing_pages')
      .select('id', { count: 'exact', head: true })
      .eq('published', true),
  ])
  const error = pages.error || articles.error || lps.error
  return { data: (pages.count || 0) + (articles.count || 0) + (lps.count || 0), error }
}

export interface ResumoSyncPlataforma {
  platform: string
  nome: string
  cor: string | null
  ultimaSincronizacao: string | null
  sucessos24h: number
  erros24h: number
  avisos24h: number
  /** Última rodada do robô (integracao_batimentos), mesmo sem nada para mexer. */
  ultimaRodada: string | null
  resultadoRodada: string | null
  detalheRodada: string | null
  intervaloEsperadoMin: number | null
}

/**
 * Resumo do sync_log por plataforma ativa. O sync_log tem o mesmo status
 * escrito de dois jeitos (success/sucesso, erro/error) e também "warning":
 * todos são contados.
 */
export const getResumoSync = async () => {
  const { data: plataformas, error: erroPlat } = await supabase
    .from('plataformas')
    .select('id, slug, nome, cor')
    .eq('ativo', true)
    .order('nome')
  if (erroPlat) return { data: null, error: erroPlat }
  if (!plataformas || plataformas.length === 0) return { data: [], error: null }

  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const [recentes, batimentos, ...ultimos] = await Promise.all([
    supabase.from('sync_log').select('plataforma_id, status').gte('created_at', desde).limit(5000),
    supabase
      .from('integracao_batimentos' as never)
      .select('plataforma_id, ultima_execucao, resultado, detalhe, intervalo_esperado_min'),
    ...plataformas.map((p) =>
      supabase
        .from('sync_log')
        .select('created_at')
        .eq('plataforma_id', p.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
  ])
  const error = recentes.error || ultimos.find((u) => u.error)?.error || null
  if (error) return { data: null, error }
  // Se a tabela de batimentos ainda não existir (antes da migration), o painel segue sem ela.
  const rodadas = (batimentos.error ? [] : (batimentos.data ?? [])) as unknown as {
    plataforma_id: string
    ultima_execucao: string
    resultado: string
    detalhe: string | null
    intervalo_esperado_min: number
  }[]

  const linhas: ResumoSyncPlataforma[] = plataformas.map((p, i) => {
    const doPortal = (recentes.data || []).filter((r) => r.plataforma_id === p.id)
    const rodada = rodadas.find((b) => b.plataforma_id === p.id)
    const conta = (lista: string[]) =>
      doPortal.filter((r) => lista.includes(String(r.status || '').toLowerCase())).length
    return {
      platform: p.slug,
      nome: p.nome,
      cor: p.cor,
      ultimaSincronizacao: (ultimos[i].data as { created_at: string } | null)?.created_at ?? null,
      sucessos24h: conta(STATUS_SYNC_OK),
      erros24h: conta(STATUS_SYNC_ERRO),
      avisos24h: conta(STATUS_SYNC_AVISO),
      ultimaRodada: rodada?.ultima_execucao ?? null,
      resultadoRodada: rodada?.resultado ?? null,
      detalheRodada: rodada?.detalhe ?? null,
      intervaloEsperadoMin: rodada?.intervalo_esperado_min ?? null,
    }
  })
  return { data: linhas, error: null }
}
