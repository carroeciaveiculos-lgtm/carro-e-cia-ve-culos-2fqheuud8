// Leitura dos e-mails de lead dos portais (07/12/2026, Fase 1 do plano de paridade com a Skalo,
// docs/plano-paridade-skalo.md). Regras puras: reconhecer o portal pelo remetente e tirar do texto
// nome, telefone, e-mail e veículo do cliente.
//
// Adaptado de `supabase/functions/_shared/portaisEmail.ts` do projeto Nina (bloco P1, 04/12/2026),
// que já leu leads reais do NaPista com essas regras. Se mudar uma, avalie a outra.

export type PortalEmail = 'napista' | 'webmotors' | 'olx' | 'mercadolivre'

/** Domínios de remetente de cada portal (o e-mail do lead sai de um deles). */
const DOMINIOS: Record<PortalEmail, string[]> = {
  napista: ['napista.com.br'],
  webmotors: ['webmotors.com.br'],
  olx: ['olx.com.br'],
  mercadolivre: ['mercadolivre.com', 'mercadolivre.com.br', 'mercadolibre.com', 'mercadopago.com'],
}

function dominioDe(endereco: string): string {
  const m = endereco.toLowerCase().match(/@([a-z0-9.-]+)/)
  return m ? m[1] : ''
}

function doDominio(dominio: string, base: string): boolean {
  return dominio === base || dominio.endsWith(`.${base}`)
}

/** Portal pelo remetente (ex.: "NaPista" <noreply@napista.com.br>). Null se não for portal. */
export function portalDoRemetente(remetente: string): PortalEmail | null {
  const dominio = dominioDe(remetente)
  if (!dominio) return null
  for (const [portal, bases] of Object.entries(DOMINIOS) as [PortalEmail, string[]][]) {
    if (bases.some((b) => doDominio(dominio, b))) return portal
  }
  return null
}

export interface LeadDoEmail {
  nome: string | null
  telefone: string | null
  email: string | null
  veiculo: string | null
}

const RE_EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// Celular ou fixo do Brasil, com ou sem +55 e DDD entre parênteses.
const RE_TELEFONE = /(?:\+?55[\s.-]?)?\(?\b[1-9]\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g

function valorDoRotulo(texto: string, rotulos: string[]): string | null {
  for (const r of rotulos) {
    const m = texto.match(new RegExp(`(?:^|\\n)\\s*${r}\\s*:\\s*([^\\n]+)`, 'i'))
    if (m && m[1].trim()) return m[1].trim()
  }
  return null
}

/** Só dígitos; descarta 0800/0300 e números curtos. */
function telefoneLimpo(bruto: string): string | null {
  const d = bruto.replace(/\D/g, '')
  if (/^0[38]00/.test(d)) return null
  return d.length >= 10 ? d : null
}

export function htmlParaTexto(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
}

export function extrairLeadDoEmail(
  portal: PortalEmail | null,
  assunto: string,
  texto: string,
  ignorarEmails: string[] = [],
): LeadDoEmail {
  const t = (texto ?? '').replace(/\r/g, '')
  const ignorar = ignorarEmails.map((e) => e.toLowerCase())
  const dominiosPortais = Object.values(DOMINIOS).flat()

  // E-mail: o primeiro que não é do portal nem da própria loja.
  const email =
    (t.match(RE_EMAIL) ?? [])
      .map((e) => e.toLowerCase())
      .find(
        (e) => !ignorar.includes(e) && !dominiosPortais.some((b) => doDominio(dominioDe(e), b)),
      ) ?? null

  const telRotulo = valorDoRotulo(t, ['Telefone', 'Celular', 'WhatsApp', 'Fone'])
  const telefone =
    (telRotulo && telefoneLimpo(telRotulo)) ||
    (t.match(RE_TELEFONE) ?? []).map(telefoneLimpo).find(Boolean) ||
    null

  let nome = valorDoRotulo(t, ['Nome', 'Nome do cliente', 'Cliente'])
  if (!nome) {
    const m = assunto.match(/^\s*(.+?)\s+(?:está|esta)\s+interessad[oa]/i)
    if (m) nome = m[1].trim()
  }

  let veiculo = valorDoRotulo(t, [
    'Veículo',
    'Veiculo',
    'Veículo de interesse',
    'Anúncio',
    'Anuncio',
  ])
  if (!veiculo && portal === 'napista') {
    const m = t.match(/Ve[íi]culo de interesse\s+([^\n]+?)\s+R\$/i)
    if (m) veiculo = m[1].trim()
  }

  return { nome, telefone, email, veiculo }
}
