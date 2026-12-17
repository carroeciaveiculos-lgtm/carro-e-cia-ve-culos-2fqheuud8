// Primeira mensagem da Clara a lead de portal (NaPista, Webmotors, OLX, Mercado Livre).
// 09/12/2026, decisão da Adriana: a Clara responde TODO lead de portal, 24 h por dia, como a IA do
// Skalo. Lead de portal não tem conversa aberta no WhatsApp, então a abertura é por TEMPLATE
// aprovado (texto livre fora da janela de 24 h é recusado pela Meta, erro 131047).
// Lógica de decisão pura (sem banco nem rede) para poder ser testada.

// Template com a persona "Adriana" (o `boas_vindas_portal`, com "Clara", foi submetido antes e não é usado).
export const TEMPLATE_ABERTURA_PORTAL = 'boas_vindas_portal_adriana'

// 17/12/2026 (Dryka autorizou): plano B quando a Meta recusa a abertura de DIVULGAÇÃO.
// O `boas_vindas_portal_adriana` é categoria MARKETING e cai no limite por usuário da Meta
// (erro 131049; o 130472 é o "experimento" dela que também barra marketing). Lead real afetado:
// OLX em 17/12, nada chegou ao cliente. O modelo de SERVIÇO (UTILITY) abaixo foi enviado à Meta
// em 17/12 (id 1015270567836604); só é usado quando estiver APPROVED em whatsapp_templates.
// Fontes: https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
// e https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits/
// (depois do 131049, esperar pelo menos 24 h antes de reenviar; antes disso dá o mesmo erro).
export const TEMPLATE_ABERTURA_PORTAL_SERVICO = 'contato_portal_adriana'

/** Erros da Meta que barram só modelo de divulgação: vale tentar o de serviço / mais tarde. */
export const ERROS_LIMITE_DIVULGACAO = new Set(['131049', '130472'])

/** Espera antes da nova tentativa: 24 h da Meta + 1 h de folga. */
export const ESPERA_NOVA_TENTATIVA_MS = 25 * 60 * 60 * 1000

// Marcadores em lead_eventos.tipo. O fluxo do chat do portal lê estes marcadores para não mandar
// mensagem em dobro: com 'reagendada' pendente, o WhatsApp ainda vai tentar.
export const EVENTO_ABERTURA_REAGENDADA = 'abertura_whatsapp_reagendada'
export const EVENTO_ABERTURA_ESGOTADA = 'abertura_whatsapp_esgotada'
/** A nova tentativa não foi feita porque o caso mudou (cliente escreveu, IA desligada...). */
export const EVENTO_ABERTURA_CANCELADA = 'abertura_whatsapp_cancelada'

export interface ModelosAbertura {
  divulgacaoAprovado: boolean
  servicoAprovado: boolean
}

/**
 * Ordem dos modelos a tentar. Na 1ª vez: divulgação e, se a Meta barrar, serviço. Na nova
 * tentativa (24 h depois): serviço primeiro, que não depende do limite de divulgação.
 */
export function ordemModelos(m: ModelosAbertura, novaTentativa: boolean): string[] {
  const ordem = novaTentativa
    ? [TEMPLATE_ABERTURA_PORTAL_SERVICO, TEMPLATE_ABERTURA_PORTAL]
    : [TEMPLATE_ABERTURA_PORTAL, TEMPLATE_ABERTURA_PORTAL_SERVICO]
  return ordem.filter((nome) =>
    nome === TEMPLATE_ABERTURA_PORTAL ? m.divulgacaoAprovado : m.servicoAprovado,
  )
}

/** Depois de todas as tentativas falharem: reagendar (só na 1ª vez e só por limite), ou desistir. */
export function proximoPassoFalha(
  codigo: string | null,
  novaTentativa: boolean,
): 'reagendar' | 'esgotada' | 'nada' {
  if (!codigo || !ERROS_LIMITE_DIVULGACAO.has(codigo)) return 'nada'
  return novaTentativa ? 'esgotada' : 'reagendar'
}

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
