import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/types'
import { mensagemErroAmigavel } from '@/lib/friendly-error'

type AgendamentoRow = Database['public']['Tables']['agendamentos_visita']['Row']
type LeadRow = Database['public']['Tables']['leads']['Row']

export type LeadDoAgendamento = Pick<
  LeadRow,
  | 'id'
  | 'nome'
  | 'telefone'
  | 'email'
  | 'origem'
  | 'status'
  | 'temperatura'
  | 'veiculo_interesse'
  | 'forma_pagamento'
  | 'ai_summary'
>

export type Agendamento = AgendamentoRow & {
  leads: LeadDoAgendamento | null
  veiculos: { id: string; marca: string | null; modelo: string | null } | null
}

export const STATUS_AGENDAMENTO = ['agendado', 'realizado', 'nao_compareceu', 'cancelado'] as const

export const STATUS_LABEL: Record<string, string> = {
  agendado: 'Agendado',
  realizado: 'Compareceu',
  cancelado: 'Cancelado',
  nao_compareceu: 'Não compareceu',
}

/** Cancelado porque ganhou outro horário aparece como "Reagendado" na tela. */
export const rotuloStatus = (status: string, reagendado: boolean) =>
  reagendado && status === 'cancelado' ? 'Reagendado' : STATUS_LABEL[status] || status

export const STATUS_COLOR: Record<string, string> = {
  agendado: 'bg-blue-100 text-blue-700 border-blue-200',
  realizado: 'bg-green-100 text-green-700 border-green-200',
  cancelado: 'bg-slate-100 text-slate-600 border-slate-200',
  nao_compareceu: 'bg-red-100 text-red-700 border-red-200',
}

export type TipoAgendamento = 'visita' | 'avaliacao' | 'videochamada'

const TIPO_LABEL: Record<string, string> = {
  visita: 'Visita',
  avaliacao: 'Avaliação',
  videochamada: 'Videochamada',
}

export const rotuloTipo = (tipo: string) => TIPO_LABEL[tipo] || tipo

/** Cliente confirmou a presença e o horário ainda está de pé (selo "Confirmou"). */
export const presencaConfirmada = (a: Pick<Agendamento, 'status' | 'confirmado_em'>) =>
  a.status === 'agendado' && !!a.confirmado_em

const FUSO_LOJA = 'America/Sao_Paulo'

/** Dia do agendamento no horário da loja, no formato `2026-11-12` (chave do calendário). */
export const diaDoAgendamento = (dataHora: string) =>
  new Date(dataHora).toLocaleDateString('en-CA', { timeZone: FUSO_LOJA })

export const horaDoAgendamento = (dataHora: string) =>
  new Date(dataHora).toLocaleTimeString('pt-BR', {
    timeZone: FUSO_LOJA,
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * Decide se um agendamento entra no número "( 3 )" que aparece no dia do
 * calendário.
 *
 * Regra da Adriana (12/11/2026): conta TUDO o que foi marcado, inclusive
 * cancelado e "não veio" — o número é o total real de visitas agendadas no
 * dia. Nenhum agendamento é apagado: o resultado fica no `status`, e é dele
 * que saem os relatórios (marcadas x vieram x não vieram).
 */
export const contaNoNumeroDoDia = (_agendamento: Pick<Agendamento, 'status'>) => true

export const listarAgendamentos = async () => {
  const { data, error } = await supabase
    .from('agendamentos_visita')
    .select(
      '*, leads(id, nome, telefone, email, origem, status, temperatura, veiculo_interesse, forma_pagamento, ai_summary), veiculos(id, marca, modelo)',
    )
    .order('data_hora', { ascending: true })
  return { data: (data ?? []) as unknown as Agendamento[], error }
}

export const atualizarStatusAgendamento = async (id: string, status: string) => {
  const { error } = await supabase.from('agendamentos_visita').update({ status }).eq('id', id)
  return { error }
}

/**
 * Resumo para o relatório de agendamentos (A3, 24/11/2026).
 *
 * Regra da Adriana (24/11/2026): VISITA só conta quando o agendamento foi
 * marcado como "Compareceu" (status `realizado`). Remarcar não vira duas
 * visitas — o agendamento antigo fica cancelado e só o que o cliente de fato
 * compareceu entra em "Visitas". Taxa de comparecimento considera só os
 * agendamentos que já têm resultado (veio ou não veio); cancelado e ainda
 * agendado ficam de fora da conta.
 */
export type ResumoAgendamentos = {
  total: number
  visitas: number
  naoVieram: number
  cancelados: number
  aindaAgendados: number
  /** Agendados com data já passada, sem resultado marcado. */
  semResultado: number
  /** 0 a 100, ou null quando ainda não há resultado pra calcular. */
  taxaComparecimento: number | null
}

export const resumirAgendamentos = (
  lista: Pick<Agendamento, 'status' | 'data_hora'>[],
): ResumoAgendamentos => {
  const agora = Date.now()
  const conta = (status: string) => lista.filter((a) => a.status === status).length
  const visitas = conta('realizado')
  const naoVieram = conta('nao_compareceu')
  const comResultado = visitas + naoVieram
  return {
    total: lista.length,
    visitas,
    naoVieram,
    cancelados: conta('cancelado'),
    aindaAgendados: conta('agendado'),
    semResultado: lista.filter(
      (a) => a.status === 'agendado' && new Date(a.data_hora).getTime() < agora,
    ).length,
    taxaComparecimento: comResultado > 0 ? Math.round((visitas / comResultado) * 100) : null,
  }
}

/**
 * Agendamento manual (16/12/2026, pedido da Adriana): quando o colaborador
 * arrasta o lead para "Agendamentos" no Kanban, ele preenche o que combinou
 * com o cliente. Grava o agendamento e move o lead para a etapa, na mesma
 * ordem que a Clara faz em `agendar_visita` (ai-sdr). Se a gravação do
 * agendamento falhar, o lead NÃO muda de etapa.
 *
 * Depois de gravar, chama a função `aviso-agendamento-manual`, que avisa a
 * equipe no WhatsApp e no sino do painel como o aviso da Clara.
 *
 * Atenção: o agendamento entra nos mesmos robôs dos da Clara — o lembrete ao
 * cliente pelo WhatsApp 1 a 3 h antes (`lembrete-agendamento-cron`) e, se
 * ficar sem resultado 2 h depois do horário, vira "Não compareceu" com
 * mensagem de remarcar (`agendamento-no-show-cron`).
 */
export type NovoAgendamentoManual = {
  leadId: string
  /** Data e hora no horário da loja já convertidas para ISO (com -03:00). */
  dataHora: string
  tipo: TipoAgendamento
  veiculoId: string | null
  observacoes: string | null
}

export const criarAgendamentoManual = async (novo: NovoAgendamentoManual) => {
  const { data, error } = await supabase
    .from('agendamentos_visita')
    .insert({
      lead_id: novo.leadId,
      data_hora: novo.dataHora,
      tipo: novo.tipo,
      veiculo_id: novo.veiculoId,
      observacoes: novo.observacoes,
    })
    .select('id')
    .single()
  if (error) return { error }
  const { error: erroLead } = await supabase
    .from('leads')
    .update({ status: 'agendamento' })
    .eq('id', novo.leadId)
  // Aviso à equipe no WhatsApp e no sino, igual ao da Clara (pedido da Adriana, 16/12/2026).
  // Falha no aviso não desfaz o agendamento: só fica no log da função.
  if (data?.id) avisarEquipe(data.id)
  return { error: erroLead }
}

const avisarEquipe = (agendamentoId: string) => {
  supabase.functions
    .invoke('aviso-agendamento-manual', { body: { agendamento_id: agendamentoId } })
    .then(({ error }) => {
      if (error) console.error('Aviso de agendamento manual falhou:', error)
    })
}

/**
 * Reagendar (21/12/2026, pedido da Adriana): o horário antigo sai como
 * cancelado (ou continua "Não compareceu", se o cliente já tinha faltado) e
 * nasce um agendamento novo ligado a ele por `reagendado_de`. A função do banco
 * faz tudo de uma vez: ou grava as duas coisas, ou nenhuma. A equipe recebe o
 * mesmo aviso do agendamento manual, com a palavra "reagendamento".
 */
export const reagendarAgendamento = async (id: string, dataHora: string, observacoes: string) => {
  const { data, error } = await supabase.rpc('reagendar_agendamento', {
    p_id: id,
    p_data_hora: dataHora,
    p_observacoes: observacoes,
  })
  if (error) {
    // P0001 = recusa escrita em português na própria função do banco.
    return { error: error.code === 'P0001' ? error.message : mensagemErroAmigavel(error) }
  }
  if (data) avisarEquipe(data)
  return { error: null }
}

/** Ids dos agendamentos que já foram trocados por um novo horário. */
export const idsReagendados = (lista: Pick<Agendamento, 'reagendado_de'>[]) =>
  new Set(lista.map((a) => a.reagendado_de).filter((id): id is string => !!id))

/**
 * Quantos agendamentos ativos já existem no mesmo período (manhã até 11:59,
 * tarde a partir de 12:00) do dia escolhido. A capacidade que a Adriana
 * passou em 19/09/2026 é de 3 por período; a Clara bloqueia acima disso, o
 * formulário manual só avisa (quem combinou com o cliente decide).
 */
export const contarAgendadosNoPeriodo = async (dia: string, hora: string, ignorarId?: string) => {
  const manha = Number(hora.slice(0, 2)) < 12
  const inicio = new Date(`${dia}T${manha ? '00:00:00' : '12:00:00'}-03:00`).toISOString()
  const fim = new Date(`${dia}T${manha ? '11:59:59' : '23:59:59'}-03:00`).toISOString()
  let consulta = supabase
    .from('agendamentos_visita')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'agendado')
    .gte('data_hora', inicio)
    .lte('data_hora', fim)
  // No reagendamento, o horário que está saindo não ocupa vaga.
  if (ignorarId) consulta = consulta.neq('id', ignorarId)
  const { count, error } = await consulta
  return { count: count ?? 0, manha, error }
}

/** Agendamento ainda em aberto do lead (status "agendado"), o mais próximo. */
export const getAgendamentoAtivoDoLead = async (leadId: string) => {
  const { data, error } = await supabase
    .from('agendamentos_visita')
    .select('id, data_hora, tipo')
    .eq('lead_id', leadId)
    .eq('status', 'agendado')
    .order('data_hora', { ascending: true })
    .limit(1)
    .maybeSingle()
  return { data, error }
}
