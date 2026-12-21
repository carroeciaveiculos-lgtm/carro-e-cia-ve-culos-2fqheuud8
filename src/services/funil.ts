import { supabase } from '@/lib/supabase/client'
import type { Funil } from '@/lib/funil'

/** Totais do funil no período (datas 'AAAA-MM-DD'). O banco nunca devolve dado de cliente. */
export const getFunil = async (inicio: string, fim: string) => {
  const { data, error } = await supabase.rpc('relatorio_funil', { p_inicio: inicio, p_fim: fim })
  return { data: (data as unknown as Funil | null) ?? null, error }
}

/** Nome da campanha que trouxe o lead, ou null quando não dá para saber. */
export const getCampanhaDoLead = async (lead: {
  anuncio_id?: string | null
  campanha_id?: string | null
}): Promise<string | null> => {
  if (lead.campanha_id) {
    const { data } = await supabase
      .from('anuncio_mensagens')
      .select('campanha_nome')
      .eq('campanha_id', lead.campanha_id)
      .limit(1)
    return data?.[0]?.campanha_nome ?? `Google, campanha ${lead.campanha_id}`
  }
  if (!lead.anuncio_id) return null
  // ads_criativos ainda não está nos tipos gerados.
  const { data } = await (supabase as any)
    .from('ads_criativos')
    .select('campanha_nome')
    .eq('anuncio_id', lead.anuncio_id)
    .limit(1)
  return data?.[0]?.campanha_nome ?? null
}
