// Primeira mensagem da Clara a lead de portal (NaPista, Webmotors, OLX, Mercado Livre).
// 09/12/2026, decisão da Adriana: a Clara responde TODO lead de portal, 24 h por dia, como a IA do
// Skalo. Lead de portal não tem conversa aberta no WhatsApp, então a abertura é por TEMPLATE
// aprovado (texto livre fora da janela de 24 h é recusado pela Meta, erro 131047).
// Lógica de decisão pura (sem banco nem rede) para poder ser testada.

// Template com a persona "Adriana" (o `boas_vindas_portal`, com "Clara", foi submetido antes e não é usado).
export const TEMPLATE_ABERTURA_PORTAL = 'boas_vindas_portal_adriana'

const ROTULO_PORTAL: Record<string, string> = {
  napista: 'NaPista',
  webmotors: 'Webmotors',
  olx: 'OLX',
  mercadolivre: 'Mercado Livre',
  // 12/12/2026, decisão da Adriana: lead do formulário do Google Ads também recebe a abertura, com o
  // mesmo template. O {{3}} vira "internet" ("…que anunciamos na internet"), pois "na Google" soaria errado.
  google_ads: 'internet',
}

export interface LeadAbertura {
  nome?: string | null
  telefone?: string | null
  origem?: string | null
  ai_enabled?: boolean | null
  veiculo_interesse?: string | null
}

export interface ContextoAbertura {
  /** Mensagens já trocadas com o lead (cliente, Clara ou atendente). */
  mensagens: number
  templateAprovado: boolean
  /** Telefone é de alguém da equipe (nunca vira conversa de cliente). */
  equipe: boolean
}

export type DecisaoAbertura =
  | { enviar: true; parametros: [string, string, string] }
  | { enviar: false; motivo: string }

// Parâmetro de template não aceita quebra de linha, tab nem 4+ espaços seguidos.
function limpar(valor: string, max = 120): string {
  return (valor || '')
    .replace(/[\n\r\t]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .slice(0, max)
}

// 10/12/2026, decisão da Adriana: sem nome de verdade, a saudação vira "Olá, seja bem-vindo!"
// (o template é "Olá, {{1}}! Aqui é a Adriana…", então {{1}} = "seja bem-vindo"). Antes era "tudo bem".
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

// Só o PRIMEIRO nome entra na abordagem (nunca o nome completo).
export function primeiroNome(nome?: string | null): string {
  const n = limpar(nome ?? '', 60)
  // "Lead olx" é o nome provisório quando o portal não informou o cliente.
  if (!n || /^lead\b/i.test(n)) return SAUDACAO_SEM_NOME
  const p = n.split(' ')[0].replace(/[.,;:!?]+$/, '')
  // Precisa ser só letras (com acento ou hífen), ter 2+ letras e não ser um falso nome.
  if (!/^[\p{L}][\p{L}'-]+$/u.test(p) || FALSOS_NOMES.has(p.toLowerCase())) return SAUDACAO_SEM_NOME
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()
}

export function decidirAbertura(lead: LeadAbertura, ctx: ContextoAbertura): DecisaoAbertura {
  const portal = ROTULO_PORTAL[String(lead.origem ?? '').toLowerCase()]
  if (!portal) return { enviar: false, motivo: 'origem_nao_e_portal' }
  if (!lead.telefone) return { enviar: false, motivo: 'sem_telefone' }
  if (ctx.equipe) return { enviar: false, motivo: 'telefone_da_equipe' }
  if (lead.ai_enabled === false) return { enviar: false, motivo: 'ia_desligada' }
  if (ctx.mensagens > 0) return { enviar: false, motivo: 'ja_tem_conversa' }
  if (!ctx.templateAprovado) return { enviar: false, motivo: 'template_nao_aprovado' }
  const veiculo = limpar(lead.veiculo_interesse ?? '') || 'nosso estoque'
  return { enviar: true, parametros: [primeiroNome(lead.nome), veiculo, portal] }
}

export function renderizarCorpo(corpo: string, parametros: string[]): string {
  return corpo.replace(/\{\{(\d+)\}\}/g, (_, n) => parametros[Number(n) - 1] ?? '')
}
