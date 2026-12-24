import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/types'

export type Depoimento = Pick<
  Database['public']['Tables']['site_depoimentos']['Row'],
  'id' | 'nome_cliente' | 'texto' | 'estrelas' | 'tipo' | 'foto_url'
>

/** Depoimentos publicados em Design > Depoimentos. O id desempata, para a ordem não mudar a cada visita. */
export const getDepoimentosPublicados = async (limite = 10) => {
  const { data, error } = await supabase
    .from('site_depoimentos')
    .select('id, nome_cliente, texto, estrelas, tipo, foto_url')
    .eq('publicado', true)
    .order('created_at', { ascending: false })
    .order('id')
    .limit(limite)
  return { data: (data ?? []) as Depoimento[], error }
}
