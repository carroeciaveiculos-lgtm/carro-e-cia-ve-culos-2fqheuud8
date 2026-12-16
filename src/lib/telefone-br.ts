// Telefone de celular/fixo brasileiro no formato que a loja grava em `leads.telefone`
// (55 + DDD + número, só dígitos — ex.: 5534999998888). Usado no "Iniciar nova conversa".
// Devolve null se não der para montar um número válido.
export function normalizarTelefoneBr(entrada: string): string | null {
  let d = (entrada || '').replace(/\D/g, '')
  if (d.startsWith('0')) d = d.replace(/^0+/, '')
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (!d.startsWith('55') || (d.length !== 12 && d.length !== 13)) return null
  const ddd = Number(d.slice(2, 4))
  if (ddd < 11 || ddd > 99) return null
  // Celular com 9 dígitos precisa começar com 9.
  if (d.length === 13 && d[4] !== '9') return null
  return d
}
