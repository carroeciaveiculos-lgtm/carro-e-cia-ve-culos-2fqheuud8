// Horário da loja, num lugar só para a Clara (ai-sdr). Funções puras: dá para testar fora do Deno.
// Dryka, 15/12/2026: seg a sex 8h às 18h, sáb 8h às 12h, domingo fechado.

const ABRE = 8
// O Brasil não tem horário de verão desde 2019: -03:00 vale o ano todo.
const OFFSET_BRASILIA_MS = 3 * 60 * 60 * 1000
const DIA_MS = 24 * 60 * 60 * 1000

/**
 * Dias com horário diferente (data de Brasília: hora em que fecha; 0 = não abre).
 * Dryka, 24/12/2026: fechada em 25/12 e 1º/1; em 24 e 31/12 fecha às 12h.
 * Para outro feriado, acrescente a data aqui.
 */
const DIAS_ESPECIAIS: Record<string, number> = {
  '2026-12-24': 12,
  '2026-12-25': 0,
  '2026-12-31': 12,
  '2027-01-01': 0,
}

const NOMES = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
]

/** Data deslocada para Brasília: ler sempre com getUTC*. */
const emBrasilia = (data: Date) => new Date(data.getTime() - OFFSET_BRASILIA_MS)
const chave = (local: Date) => local.toISOString().slice(0, 10)
const diaMes = (local: Date) => chave(local).slice(5).split('-').reverse().join('/')

/** Hora em que a loja fecha no dia; 0 = não abre. */
function fechaAs(local: Date): number {
  const especial = DIAS_ESPECIAIS[chave(local)]
  if (especial !== undefined) return especial
  const dia = local.getUTCDay()
  return dia === 0 ? 0 : dia === 6 ? 12 : 18
}

export function lojaAbertaEm(data: Date): boolean {
  const local = emBrasilia(data)
  const hora = local.getUTCHours()
  return hora >= ABRE && hora < fechaAs(local)
}

/** Situação da loja agora e, se fechada, quando reabre ("amanhã às 8h", "no sábado às 8h"). */
export function situacaoDaLoja(agora: Date): { aberta: boolean; reabre: string } {
  if (lojaAbertaEm(agora)) return { aberta: true, reabre: '' }
  const local = emBrasilia(agora)
  if (local.getUTCHours() < ABRE && fechaAs(local) > 0) {
    return { aberta: false, reabre: `hoje às ${ABRE}h` }
  }
  let dias = 1
  while (dias < 14 && fechaAs(new Date(local.getTime() + dias * DIA_MS)) === 0) dias++
  if (dias === 1) return { aberta: false, reabre: `amanhã às ${ABRE}h` }
  const volta = new Date(local.getTime() + dias * DIA_MS).getUTCDay()
  return { aberta: false, reabre: `${volta === 6 ? 'no' : 'na'} ${NOMES[volta]} às ${ABRE}h` }
}

/** Dias especiais de hoje até 10 dias à frente, em texto. Vazio = nenhum. */
function diasEspeciaisProximos(agora: Date): string {
  const hoje = emBrasilia(agora)
  const lista: string[] = []
  for (let i = 0; i <= 10; i++) {
    const local = new Date(hoje.getTime() + i * DIA_MS)
    const fecha = DIAS_ESPECIAIS[chave(local)]
    if (fecha === undefined) continue
    const quando = i === 0 ? ', HOJE' : i === 1 ? ', AMANHÃ' : ''
    const horario = fecha === 0 ? 'loja FECHADA o dia todo' : `aberta só das ${ABRE}h às ${fecha}h`
    lista.push(`${diaMes(local)} (${NOMES[local.getUTCDay()]}${quando}): ${horario}`)
  }
  return lista.join('; ')
}

/** Aviso que entra nas instruções da Clara só perto dos dias especiais. */
export function montarNotaDiasEspeciais(agora: Date): string {
  const lista = diasEspeciaisProximos(agora)
  if (!lista) return ''
  const loja = situacaoDaLoja(agora)
  const estado = loja.aberta
    ? 'Neste momento a loja está aberta.'
    : `Neste momento a loja está fechada e reabre ${loja.reabre}.`
  return `\nHORÁRIO ESPECIAL DE FIM DE ANO (vence qualquer outro horário escrito nestas instruções ou já dito na conversa): ${lista}. ${estado} Nos dias fechados não ofereça visita, avaliação nem videochamada e não prometa retorno da equipe; diga o próximo dia em que a loja abre. Não puxe o assunto se não vier ao caso.`
}

/** Null = pode agendar neste horário. */
export function recusaForaDoHorario(data: Date, agora = new Date()): string | null {
  if (lojaAbertaEm(data)) return null
  const especiais = diasEspeciaisProximos(agora)
  return `Horário fora do funcionamento da loja (segunda a sexta das 8h às 18h, sábado das 8h às 12h, domingo fechado${especiais ? `; dias especiais: ${especiais}` : ''}). Nada foi agendado. Ofereça ao cliente duas opções dentro desse horário.`
}
