import { supabase } from '@/lib/supabase/client'

// Retornos agendados com o lead (tabela `followups`). Desde 16/12/2026 a rotina
// avisar_followups_vencidos() avisa o responsável (sino + celular) na hora combinada.

// Avisado ao criar/alterar um retorno, para a ficha do lead recarregar a lista.
export const EVENTO_FOLLOWUPS = 'followups-alterados'

// Junta o dia escolhido no calendário com a hora digitada ("HH:MM"), no fuso do navegador.
export function dataHoraDoRetorno(dia: Date, hora: string): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hora || '').trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  const d = new Date(dia)
  d.setHours(h, min, 0, 0)
  return d
}

export const criarFollowup = async ({
  leadId,
  quando,
  responsavelId,
}: {
  leadId: string
  quando: Date
  responsavelId: string | null
}) => {
  const { data, error } = await supabase
    .from('followups')
    .insert({
      lead_id: leadId,
      // `data_agendada` é timestamp sem fuso: gravamos sempre em UTC (a rotina compara em UTC).
      data_agendada: quando.toISOString(),
      responsavel_id: responsavelId,
      lembrete: 'Retorno de contato programado',
    })
    .select('id')
    .single()
  return { data, error }
}

export const listarFollowupsDoLead = async (leadId: string) => {
  const { data, error } = await supabase
    .from('followups')
    .select('id, data_agendada, lembrete, concluido')
    .eq('lead_id', leadId)
    .order('data_agendada', { ascending: false })
    .limit(10)
  return { data, error }
}

export const marcarFollowupConcluido = async (id: string, concluido: boolean) => {
  const { error } = await supabase.from('followups').update({ concluido }).eq('id', id)
  return { error }
}

// `data_agendada` volta do banco sem fuso ("2026-12-16T12:00:00"): é UTC.
export function dataDoFollowup(valor: string): Date {
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(valor) ? valor : `${valor}Z`)
}
