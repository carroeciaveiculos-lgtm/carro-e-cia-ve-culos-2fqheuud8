// 23/12/2026 (pedido da Dryka): cancelar a visita quando o cliente diz que não vem, oferecer
// videochamada com o consultor e registrar a presença confirmada (selo "Confirmou" na agenda).
// Caso real de 22/12: o cliente respondeu ao lembrete que não mora em Uberaba, a visita continuou
// marcada e ele recebeu a mensagem de falta.
//
// Fica aqui (e não em _shared/gemini-client.ts) para o deploy afetar só o ai-sdr.

export type AgendamentoAberto = { id: string; data_hora: string; tipo: string }

export const CANCELAR_AGENDAMENTO = {
  name: 'cancelar_agendamento',
  description:
    'Cancelar a visita, avaliação ou videochamada em aberto deste cliente, quando ele disser que NÃO vem e não escolheu outro dia e horário. ' +
    'Se ele já escolheu um novo dia e horário para o mesmo tipo de encontro, NÃO use: chame agendar_visita, que troca o horário sozinha.',
  parameters: {
    type: 'OBJECT',
    properties: {
      motivo: {
        type: 'STRING',
        description: 'Motivo dito pelo cliente, em poucas palavras. Não invente.',
      },
      agendamento_id: {
        type: 'STRING',
        description: 'Obrigatório só quando houver mais de um agendamento em aberto.',
      },
    },
    required: ['motivo'],
  },
}

export const CONFIRMAR_PRESENCA = {
  name: 'confirmar_presenca',
  description:
    'Registrar que o cliente confirmou que vai comparecer ao agendamento em aberto (ex.: respondeu "sim", "pode me esperar", "estou indo"). ' +
    'Só use quando ele confirmar de forma clara; em dúvida, pergunte.',
  parameters: {
    type: 'OBJECT',
    properties: {
      agendamento_id: {
        type: 'STRING',
        description: 'Obrigatório só quando houver mais de um agendamento em aberto.',
      },
    },
  },
}

// deno-lint-ignore no-explicit-any
export function ajustarFerramentasAgenda(ferramentas: any[]): any[] {
  return ferramentas.map((f) => {
    if (f?.name !== 'agendar_visita') return f
    return {
      ...f,
      description:
        'Agendar visita ou avaliação presencial na loja, ou videochamada com o consultor, na data e horário escolhidos pelo cliente',
      parameters: {
        ...f.parameters,
        properties: {
          ...f.parameters.properties,
          tipo: {
            type: 'STRING',
            description:
              'visita: vem ver um carro. avaliacao: traz o carro dele. videochamada: o consultor liga por vídeo no WhatsApp do cliente.',
            enum: ['visita', 'avaliacao', 'videochamada'],
          },
        },
      },
    }
  })
}

export const nomeDoTipo = (tipo: string | null | undefined) =>
  tipo === 'avaliacao' ? 'avaliação' : tipo === 'videochamada' ? 'videochamada' : 'visita'

const OFFSET_BRASILIA_MS = 3 * 60 * 60 * 1000

/** Horário da loja (Dryka, 15/12/2026): seg a sex 8h às 18h, sáb 8h às 12h. Null = pode agendar. */
export function recusaForaDoHorario(data: Date): string | null {
  // O Brasil não tem horário de verão desde 2019: -03:00 vale o ano todo.
  const local = new Date(data.getTime() - OFFSET_BRASILIA_MS)
  const dia = local.getUTCDay()
  const minutos = local.getUTCHours() * 60 + local.getUTCMinutes()
  const fecha = dia === 0 ? 0 : dia === 6 ? 12 * 60 : 18 * 60
  if (minutos >= 8 * 60 && minutos < fecha) return null
  return 'Horário fora do funcionamento da loja (segunda a sexta das 8h às 18h, sábado das 8h às 12h, domingo fechado). Nada foi agendado. Ofereça ao cliente duas opções dentro desse horário.'
}

export const formatarQuando = (dataHora: string) =>
  new Date(dataHora).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Escolhe em qual agendamento aberto agir; nunca adivinha quando há mais de um. */
export function escolherAgendamento(
  abertos: AgendamentoAberto[],
  id?: unknown,
): { agendamento: AgendamentoAberto } | { error: string } {
  if (abertos.length === 0) return { error: 'Este cliente não tem agendamento em aberto.' }
  const escolhido = id ? abertos.find((a) => a.id === id) : undefined
  if (escolhido) return { agendamento: escolhido }
  if (abertos.length === 1) return { agendamento: abertos[0] }
  const lista = abertos
    .map((a) => `${nomeDoTipo(a.tipo)} ${formatarQuando(a.data_hora)} (agendamento_id ${a.id})`)
    .join('; ')
  return { error: `Há mais de um em aberto: ${lista}. Informe o agendamento_id certo.` }
}

export const INSTRUCAO_APOS_CANCELAR =
  'Agendamento cancelado; o cliente não receberá lembrete nem mensagem de falta dele. ' +
  'Se ele ainda tem interesse e só não pode vir à loja, ofereça agora uma videochamada com o consultor, com DUAS opções de dia e horário dentro do funcionamento da loja, e pergunte qual fica melhor para ele. ' +
  'Quando ele escolher, chame agendar_visita com tipo "videochamada". ' +
  'Se o cancelado já era uma videochamada, ofereça outro horário. Se ele desistiu ou não quer, respeite e não insista.'

export const REGRA_AGENDA = `VIDEOCHAMADA E CANCELAMENTO: videochamada também é agendada com agendar_visita (tipo "videochamada"), e a equipe já é avisada por ela, sem precisar chamar solicitar_atendimento_humano só por isso. Se o cliente com agendamento em aberto disser que não vem (não pode, mora em outra cidade, desistiu), chame cancelar_agendamento ANTES de responder, mesmo que ele não use a palavra "cancelar", e siga a instrução devolvida. Nunca diga que cancelou sem ter chamado a função. Se ele só quer outro horário e já disse qual, use agendar_visita.`

export function montarNotaAgenda(abertos: AgendamentoAberto[]): string {
  if (abertos.length === 0) return ''
  const lista = abertos
    .map((a) => `${nomeDoTipo(a.tipo)} ${formatarQuando(a.data_hora)} (agendamento_id ${a.id})`)
    .join('; ')
  return `\nAGENDAMENTO EM ABERTO deste cliente: ${lista}. Se ele confirmar que vem, chame confirmar_presenca. Se disser que não vem, chame cancelar_agendamento. Nunca mostre o agendamento_id ao cliente.`
}
