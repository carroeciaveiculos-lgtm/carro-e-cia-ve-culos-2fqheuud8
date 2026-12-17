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

/** Domínio de quem enviou (ex.: "olx.com.br"). Serve para contar os remetentes que não são portal. */
export function dominioDoRemetente(remetente: string): string {
  return dominioDe(remetente)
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
  /** O que o cliente escreveu ao portal, quando o e-mail traz (ver mensagemDoCliente). */
  mensagem?: string | null
}

// 17/12/2026 (Dryka): a mensagem que o cliente escreve no portal se perdia, porque o leitor só
// tirava nome, telefone, e-mail e veículo. Lead real da Webmotors em 17/12 sem nenhum texto do
// cliente na ficha. Os rótulos abaixo NÃO foram conferidos num e-mail real de cada portal (o
// texto do e-mail não é guardado, por proteção de dados): sem rótulo conhecido, devolve null e
// nada muda. Ajustar aqui quando houver um e-mail real de exemplo.
const ROTULOS_MENSAGEM = [
  'Mensagem do cliente',
  'Mensagem do interessado',
  'Mensagem do comprador',
  'Mensagem enviada',
  'Mensagem',
  'Comentários',
  'Comentarios',
  'Comentário',
  'Comentario',
  'Observações',
  'Observacoes',
  'Observação',
  'Observacao',
  'Pergunta',
  'Dúvida',
  'Duvida',
]
// Linha que começa outro campo do e-mail ("Telefone: ...", "Veículo: ..."): fim da mensagem.
const RE_OUTRO_ROTULO = /^[A-ZÀ-Úa-zà-ú][\wÀ-ú ()/.-]{1,40}:\s/
const MAX_MENSAGEM = 1000

/**
 * Texto que o cliente escreveu, tirado do rótulo "Mensagem:" (ou "Comentário:", "Pergunta:"...).
 * Pega o resto da linha e as linhas seguintes até uma linha vazia ou outro rótulo.
 */
export function mensagemDoCliente(texto: string): string | null {
  const linhas = (texto ?? '').replace(/\r/g, '').split('\n')
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].trim()
    const rotulo = ROTULOS_MENSAGEM.find((r) => new RegExp(`^${r}\\s*:`, 'i').test(linha))
    if (!rotulo) continue
    const partes = [linha.replace(new RegExp(`^${rotulo}\\s*:\\s*`, 'i'), '')]
    for (let j = i + 1; j < linhas.length; j++) {
      const prox = linhas[j].trim()
      if (!prox || RE_OUTRO_ROTULO.test(prox)) break
      partes.push(prox)
    }
    const msg = partes.join(' ').replace(/\s+/g, ' ').trim()
    if (msg.length >= 2) return msg.slice(0, MAX_MENSAGEM)
  }
  return null
}

const RE_EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// Celular ou fixo do Brasil, com ou sem +55 e DDD entre parênteses.
const RE_TELEFONE = /(?:\+?55[\s.-]?)?\(?\b[1-9]\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g

// Rótulos do e-mail de lead da OLX ("Nome: ...", "Email: ...", "Telefone: ..."), em qualquer
// ponto do texto: não dependem de cada campo estar sozinho numa linha.
const RE_NOME_ROTULO =
  /\bNome\s*:\s*([^\n]+?)(?=\s+(?:E-?mail|Telefone|Celular|WhatsApp|Fone)\s*:|\n|$)/i
const RE_EMAIL_ROTULO = /\bE-?mail\s*:\s*([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/i
const RE_TELEFONE_ROTULO = /\b(?:Telefone|Celular|WhatsApp|Fone)\s*:\s*([+(\d][\d\s().+-]{8,22}\d)/i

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
  /** Modo estrito (OLX): telefone e e-mail só valem se vierem com o rótulo ("Telefone:", "Email:"). */
  estrito = false,
): LeadDoEmail {
  const t = (texto ?? '').replace(/\r/g, '')
  const ignorar = ignorarEmails.map((e) => e.toLowerCase())
  const dominiosPortais = Object.values(DOMINIOS).flat()

  // E-mail: o primeiro que não é do portal nem da própria loja. No modo estrito só o que vem
  // depois do rótulo, para um e-mail qualquer do rodapé nunca virar o e-mail do cliente.
  const candidatosEmail = estrito
    ? [t.match(RE_EMAIL_ROTULO)?.[1] ?? '']
    : (t.match(RE_EMAIL) ?? [])
  const email =
    candidatosEmail
      .filter(Boolean)
      .map((e) => e.toLowerCase())
      .find(
        (e) => !ignorar.includes(e) && !dominiosPortais.some((b) => doDominio(dominioDe(e), b)),
      ) ?? null

  const telRotulo = estrito
    ? (t.match(RE_TELEFONE_ROTULO)?.[1] ?? null)
    : valorDoRotulo(t, ['Telefone', 'Celular', 'WhatsApp', 'Fone'])
  const telefone =
    (telRotulo && telefoneLimpo(telRotulo)) ||
    (estrito ? [] : (t.match(RE_TELEFONE) ?? [])).map(telefoneLimpo).find(Boolean) ||
    null

  let nome =
    (estrito ? t.match(RE_NOME_ROTULO)?.[1]?.trim() : null) ||
    valorDoRotulo(t, ['Nome', 'Nome do cliente', 'Cliente'])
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
  // Alguns e-mails trazem o veículo só no assunto (Webmotors: "Proposta para o carro usado <veículo>").
  if (!veiculo) veiculo = veiculoDoAssunto(assunto)
  if (!veiculo && portal === 'olx') veiculo = veiculoDoOlx(assunto, t)

  // NaPista não rotula o nome: ele vem na linha logo abaixo de "Dados do cliente".
  if (!nome && portal === 'napista') {
    const m = t.match(/Dados do cliente\s*\n\s*([^\n]+)/i)
    const candidato = m?.[1].trim() ?? ''
    if (candidato && candidato.length <= 80 && !/[@\d]/.test(candidato)) nome = candidato
  }

  return { nome, telefone, email, veiculo, mensagem: mensagemDoCliente(t) }
}

/** Veículo citado no assunto, quando houver. Devolve null se o assunto não segue um padrão conhecido. */
function veiculoDoAssunto(assunto: string): string | null {
  const m =
    assunto.match(/(?:sobre o an[úu]ncio|para voc[êe] sobre)\s*:\s*(.+)$/i) ??
    assunto.match(/proposta para o (?:carro|ve[íi]culo)(?: usado| novo| seminovo)?\s+(.+)$/i)
  return m ? limparVeiculo(m[1]) : null
}

function limparVeiculo(bruto: string): string | null {
  const v = bruto
    .replace(/\s+/g, ' ')
    .replace(/[\s.:;,-]+$/, '')
    .trim()
  return v.length >= 3 && v.length <= 120 ? v : null
}

/**
 * O e-mail da OLX não traz o rótulo "Veículo:". O anúncio aparece no assunto ("...sobre o anúncio:
 * <veículo>" ou "...para você sobre: <veículo>") e no cartão do corpo, na linha antes do preço.
 */
function veiculoDoOlx(assunto: string, texto: string): string | null {
  const doAssunto = assunto.match(/(?:sobre o an[úu]ncio|para voc[êe] sobre)\s*:\s*(.+)$/i)
  if (doAssunto) return limparVeiculo(doAssunto[1])
  const linhas = texto
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const iPreco = linhas.findIndex((l) => /^R\$\s*\d/.test(l))
  return iPreco > 0 ? limparVeiculo(linhas[iPreco - 1]) : null
}

/** "Identificador do lead: <uuid>" do e-mail da OLX; vira o id externo do lead. */
function identificadorDoLead(texto: string): string | null {
  const m = texto.match(/Identificador do lead\s*:\s*([\w-]{8,64})/i)
  return m ? m[1] : null
}

/** O que fazer com um e-mail de portal: criar lead ou ignorar (com o motivo, que fica registrado). */
export type TriagemEmail =
  | { tipo: 'lead'; lead: LeadDoEmail; externalId: string | null; nota: string | null }
  | { tipo: 'ignorar'; motivo: string; lead: LeadDoEmail }
  /** Cliente escreveu no chat da OLX: não há contato, a resposta só é possível no app/site da OLX. */
  | { tipo: 'aviso_chat'; lead: LeadDoEmail }

/**
 * Só vira lead o e-mail que traz um contato do cliente (telefone ou e-mail). Na OLX o contato tem
 * de vir rotulado: o aviso de chat ("Tem mensagem nova para você...") não traz contato nenhum e
 * não pode virar lead com um número qualquer do rodapé.
 */
export function triarEmailPortal(
  portal: PortalEmail | null,
  assunto: string,
  texto: string,
  ignorarEmails: string[] = [],
): TriagemEmail {
  const lead = extrairLeadDoEmail(portal, assunto, texto, ignorarEmails, portal === 'olx')
  if (lead.telefone || lead.email) {
    // NaPista/BV: crédito já aprovado é sinal de lead quente; vai para as observações do lead.
    const nota =
      portal === 'napista' && /simula[çc][ãa]o aprovada/i.test(`${assunto}\n${texto}`)
        ? 'Simulação aprovada no banco BV.'
        : null
    return { tipo: 'lead', lead, externalId: identificadorDoLead(texto ?? ''), nota }
  }
  if (
    portal === 'olx' &&
    /mensagem nova|chegou mensagem|responder agora/i.test(`${assunto}\n${texto}`)
  ) {
    // O nome vem em "chegou mensagem pra você de <nome>".
    if (!lead.nome) {
      const m = (texto ?? '').match(/chegou mensagem (?:pra|para) voc[êe] de\s+([^\n]+)/i)
      // Tira a pontuação do fim da frase ("... de Fulano!"), senão o nome não casa com o lead existente.
      const candidato = (m?.[1] ?? '').replace(/[\s!.,:;?]+$/, '').trim()
      if (candidato && candidato.length <= 80 && !/[@\d]/.test(candidato)) lead.nome = candidato
    }
    return { tipo: 'aviso_chat', lead }
  }
  return { tipo: 'ignorar', motivo: 'sem telefone nem e-mail do cliente', lead }
}

/**
 * Resumo SEM dados pessoais de um e-mail de portal descartado (13/12/2026, autorizado pela Adriana).
 * Antes, o descarte guardava só o motivo, e 31 e-mails da OLX sumiram sem dar para saber se eram
 * clientes. Guarda apenas sim/não (tinha rótulo de telefone? algo com cara de telefone? e-mail?
 * nome? veículo?) e o tamanho do texto: dá para auditar sem guardar nenhum número, nome ou texto.
 */
export function resumoDoDescartado(
  texto: string,
  lead: { nome?: string | null; veiculo?: string | null },
  ignorarEmails: string[] = [],
): string {
  const t = texto ?? ''
  const sn = (b: boolean) => (b ? 'sim' : 'nao')
  const rotuloTelefone = /\b(telefone|celular|whats\s*app|fone|contato)\b\s*:?/i.test(t)
  const numeroTelefone = /(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/.test(t)
  const ignorar = ignorarEmails.map((e) => e.toLowerCase())
  const emails = (t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []).filter(
    (e) =>
      !ignorar.includes(e.toLowerCase()) &&
      !/@(olx|napista|webmotors|mercadolivre|mercadolibre)\./i.test(e),
  )
  return [
    `rotulo_tel=${sn(rotuloTelefone)}`,
    `numero_tel=${sn(numeroTelefone)}`,
    `email=${sn(emails.length > 0)}`,
    `nome=${sn(!!lead.nome)}`,
    `veiculo=${sn(!!lead.veiculo)}`,
    `chars=${t.length}`,
  ].join(' ')
}
