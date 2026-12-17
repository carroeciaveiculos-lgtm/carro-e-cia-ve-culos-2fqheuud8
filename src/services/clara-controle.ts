import { supabase } from '@/lib/supabase/client'

// Chave geral "Parar IA / Liberar IA" (16/12/2026, como no Skalo). Tabela `clara_controle`
// (uma linha, id = 1), da migration 20261216204500_clara_controle_global.sql, ainda fora de
// types.ts, por isso o cast. Parada, a Clara não responde, não manda saudação e não faz
// follow-up. Só admin_master e gerente mudam (regra no banco).

const db = supabase as any

export type ClaraControle = {
  ativa: boolean
  motivo: string | null
  alterado_por: string | null
  alterado_em: string
}

export const lerClaraControle = async () => {
  const { data, error } = await db
    .from('clara_controle')
    .select('ativa, motivo, alterado_por, alterado_em')
    .eq('id', 1)
    .maybeSingle()
  return { data: (data as ClaraControle | null) ?? null, error }
}

export const mudarClaraControle = async (ativa: boolean, motivo: string | null) => {
  const { data, error } = await db
    .from('clara_controle')
    .update({ ativa, motivo })
    .eq('id', 1)
    .select('ativa, motivo, alterado_por, alterado_em')
  // RLS barra sem erro: a atualização simplesmente não pega nenhuma linha.
  if (!error && (!data || data.length === 0)) {
    return {
      data: null,
      error: { message: 'Só administrador ou gerente pode mudar a chave da IA.' },
    }
  }
  return { data: (data?.[0] as ClaraControle | undefined) ?? null, error }
}
