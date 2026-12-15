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

/** Só as colunas usadas nos números: nenhum nome, telefone ou e-mail de cliente. */
export const getLeadsParaDashboard = async () =>
  buscarTodasAsPaginas<LeadDashboard>(() =>
    supabase
      .from('leads')
      .select('status, origem, source, motivo_perda, created_at, updated_at')
      .order('id'),
  )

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
  const [recentes, ...ultimos] = await Promise.all([
    supabase.from('sync_log').select('plataforma_id, status').gte('created_at', desde).limit(5000),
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

  const linhas: ResumoSyncPlataforma[] = plataformas.map((p, i) => {
    const doPortal = (recentes.data || []).filter((r) => r.plataforma_id === p.id)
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
    }
  })
  return { data: linhas, error: null }
}
