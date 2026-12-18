import { supabase } from '@/lib/supabase/client'
import { buscarTodasAsPaginas } from '@/services/leads'

// Monitoramento de Campanhas (18/12/2026). Lê as tabelas que a function ads-monitoramento-sync
// preenche todo dia (só números da Meta, nenhum dado de cliente) e conta os leads do CRM por
// anúncio (leads.utm_campaign = id do anúncio, gravado pelo receive-leads no clique para WhatsApp).
// As tabelas ainda não estão nos tipos gerados, por isso o `as any`.

export interface CriativoAds {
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

export const getCriativosAds = async () => {
  const { data, error } = await db
    .from('ads_criativos')
    .select(
      'anuncio_id, nome, campanha_id, campanha_nome, conjunto_nome, formato, titulo, texto, imagem_url, status',
    )
    .eq('plataforma', 'meta')
  return { data: (data ?? null) as CriativoAds[] | null, error }
}

export const getDesempenhoAds = async (desde: string, ate: string) =>
  buscarTodasAsPaginas<DesempenhoDiario>(() =>
    db
      .from('ads_desempenho_diario')
      .select('anuncio_id, data, gasto, impressoes, alcance, cliques, conversas')
      .eq('plataforma', 'meta')
      .gte('data', desde)
      .lte('data', ate)
      .order('data')
      .order('id'),
  )

export const getPublicoAds = async (desde: string, ate: string) =>
  buscarTodasAsPaginas<PublicoDiario>(() =>
    db
      .from('ads_publico_diario')
      .select('data, dimensao, chave, gasto, impressoes, cliques, conversas')
      .eq('plataforma', 'meta')
      .gte('data', desde)
      .lte('data', ate)
      .order('data')
      .order('id'),
  )

// Data/hora da última coleta (maior atualizado_em).
export const getUltimaColetaAds = async () => {
  const { data, error } = await db
    .from('ads_desempenho_diario')
    .select('atualizado_em')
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
