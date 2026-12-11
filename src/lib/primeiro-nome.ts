// Primeiro nome para mensagens ao cliente (regra da Adriana, 10/12/2026): só o PRIMEIRO nome
// entra na saudação, e quando o cadastro não tem nome de verdade a saudação vira "seja bem-vindo".
// Cópia da regra de supabase/functions/_shared/abertura-portal.ts (o painel não importa de
// lá, pois aquele código roda em Deno). Se mudar uma, mude a outra.

export const SAUDACAO_SEM_NOME = 'seja bem-vindo'

// Palavras que portais gravam no lugar do nome (achado em leads reais: "tudo bem", "Super").
const FALSOS_NOMES = new Set([
  'tudo',
  'super',
  'cliente',
  'teste',
  'interessado',
  'anonimo',
  'anônimo',
  'usuario',
  'usuário',
  'contato',
  'whatsapp',
  'sem',
  'nao',
  'não',
  'null',
  'undefined',
])

export function primeiroNome(nome?: string | null): string {
  const n = (nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  // "Lead olx" é o nome provisório quando o portal não informou o cliente.
  if (!n || /^lead\b/i.test(n)) return SAUDACAO_SEM_NOME
  const p = n.split(' ')[0].replace(/[.,;:!?]+$/, '')
  if (!/^[\p{L}][\p{L}'-]+$/u.test(p) || FALSOS_NOMES.has(p.toLowerCase())) return SAUDACAO_SEM_NOME
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()
}
