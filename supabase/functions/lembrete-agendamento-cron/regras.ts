// Quem recebe o lembrete em cada rodada (21/12/2026, pedido da Adriana: às 7h, no dia da visita).
// Regra pura, sem banco, para poder ser testada fora do Deno.

const HORA_MS = 60 * 60 * 1000
// Brasília é UTC-3 o ano todo (sem horário de verão desde 2019).
const FUSO_MS = 3 * HORA_MS
const HORA_LEMBRETE = 7

/** Instante das 7h (Brasília) do dia em que `agora` cai. */
export function seteDaManha(agora: Date): Date {
  const local = new Date(agora.getTime() - FUSO_MS)
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), HORA_LEMBRETE) +
      FUSO_MS,
  )
}

/** Fim do dia (Brasília) em que `agora` cai. */
export function fimDoDia(agora: Date): Date {
  return new Date(seteDaManha(agora).getTime() + (24 - HORA_LEMBRETE) * HORA_MS)
}

/**
 * - Marcado antes das 7h de hoje: recebe na rodada das 7h (a das 8h é a segunda chance, se a
 *   primeira falhar).
 * - Marcado hoje depois das 7h: recebe de 1 a 3 h antes, como sempre foi. Também cobre quem ficou
 *   sem o das 7h por falha.
 * - Antes das 7h ninguém recebe.
 */
export function deveLembrarAgora(agora: Date, dataHora: Date, criadoEm: Date): boolean {
  const sete = seteDaManha(agora)
  if (agora < sete || dataHora <= agora || dataHora >= fimDoDia(agora)) return false
  const rodadaDaManha = agora.getTime() < sete.getTime() + 2 * HORA_MS
  if (rodadaDaManha && criadoEm < sete) return true
  const falta = dataHora.getTime() - agora.getTime()
  return falta >= HORA_MS && falta <= 3 * HORA_MS
}
