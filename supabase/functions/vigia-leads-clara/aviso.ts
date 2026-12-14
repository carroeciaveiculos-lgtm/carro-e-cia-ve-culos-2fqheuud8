// Montagem do e-mail do vigia de leads sem a Clara (13/12/2026). Separado do index.ts para ser
// testado sem rede nem banco. Regra: o e-mail NUNCA leva nome, telefone, e-mail ou texto de
// conversa do cliente; só o código curto do lead, a origem, horários e o link do painel (que exige
// login).

export type Categoria =
  | 'sem_contato'
  | 'contato_nao_chegou'
  | 'sem_telefone_sem_nota'
  | 'cliente_sem_resposta'

export type LeadSemClara = {
  lead_id: string
  codigo: string
  categoria: Categoria
  origem: string
  chegou_em: string
  desde: string
  minutos_sem_atendimento: number
}

export const SITE = 'https://www.carroeciamotors.com.br'
export const REPETIR_APOS_MS = 2 * 60 * 60 * 1000 // o mesmo lead só volta a disparar aviso após 2 h

export const CATEGORIAS: Record<Categoria, { titulo: string; oQueFazer: string }> = {
  sem_contato: {
    titulo: 'Tem telefone e ninguém mandou mensagem',
    oQueFazer:
      'Abra a conversa e envie a abertura. Depois avise o Claude Code: a Clara deveria ter aberto sozinha.',
  },
  contato_nao_chegou: {
    titulo: 'Tentamos, mas nenhuma mensagem chegou ao cliente',
    oQueFazer:
      'Veja o motivo no balão da mensagem. Número sem WhatsApp: ligue ou use o chat do portal. Pagamento da Meta: confira a cobrança.',
  },
  sem_telefone_sem_nota: {
    titulo: 'Chegou sem telefone e sem a sugestão de resposta da Clara',
    oQueFazer: 'Responda pelo chat ou app do portal, ou por e-mail.',
  },
  cliente_sem_resposta: {
    titulo: 'O cliente escreveu e ninguém respondeu',
    oQueFazer: 'Abra a conversa e responda. Se a Clara está ligada, avise o Claude Code.',
  },
}

export const chaveDoLead = (l: Pick<LeadSemClara, 'lead_id' | 'categoria'>) =>
  `${l.categoria}:${l.lead_id}`

/** Leads que ainda não foram avisados nas últimas 2 h (as chaves vêm do registro de avisos). */
export function separarNovos(leads: LeadSemClara[], chavesAvisadas: Set<string>) {
  return leads.filter((l) => !chavesAvisadas.has(chaveDoLead(l)))
}

function escaparHtml(texto: string) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const formatarHora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

export function formatarEspera(minutos: number) {
  if (minutos < 60) return `${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`
  const d = Math.floor(h / 24)
  return `${d} dia${d > 1 ? 's' : ''} e ${h % 24} h`
}

/** Assunto + HTML + texto simples. `novos` = os que motivaram este e-mail; `todos` = a lista inteira. */
export function montarEmail(todos: LeadSemClara[], novos: LeadSemClara[], agora = new Date()) {
  const idsNovos = new Set(novos.map(chaveDoLead))
  const quando = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(agora)
  const assunto =
    todos.length === 1
      ? '[Clara] 1 lead sem atendimento'
      : `[Clara] ${todos.length} leads sem atendimento`

  const ordem: Categoria[] = [
    'sem_contato',
    'contato_nao_chegou',
    'cliente_sem_resposta',
    'sem_telefone_sem_nota',
  ]
  const blocosHtml: string[] = []
  const blocosTexto: string[] = []
  for (const cat of ordem) {
    const doGrupo = todos.filter((l) => l.categoria === cat)
    if (doGrupo.length === 0) continue
    const info = CATEGORIAS[cat]
    // "Cliente sem resposta": o que importa é a última mensagem do cliente, não o dia em que o lead
    // chegou (um lead de semanas atrás pode ter escrito há 1 h).
    const porMensagem = cat === 'cliente_sem_resposta'
    const quandoDe = (l: LeadSemClara) => formatarHora(porMensagem ? l.desde : l.chegou_em)
    const rotuloQuando = porMensagem ? 'Última mensagem do cliente' : 'Chegou'
    const rotuloEspera = porMensagem ? 'Sem resposta há' : 'Sem atendimento há'
    const linhas = doGrupo
      .map((l) => {
        const novo = idsNovos.has(chaveDoLead(l))
          ? ' <strong style="color:#C0392B">NOVO</strong>'
          : ''
        const link = `${SITE}/admin/conversas?lead_id=${encodeURIComponent(l.lead_id)}`
        return `<tr>
          <td style="padding:6px 8px;border-bottom:1px solid #ddd;font-family:monospace">${escaparHtml(l.codigo)}${novo}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #ddd">${escaparHtml(l.origem)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #ddd">${escaparHtml(quandoDe(l))}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #ddd">${escaparHtml(formatarEspera(l.minutos_sem_atendimento))}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #ddd"><a href="${escaparHtml(link)}">abrir</a></td>
        </tr>`
      })
      .join('')
    blocosHtml.push(`<h3 style="margin:20px 0 4px">${escaparHtml(info.titulo)} (${doGrupo.length})</h3>
      <p style="margin:0 0 8px;color:#555;font-size:13px">O que fazer: ${escaparHtml(info.oQueFazer)}</p>
      <table style="border-collapse:collapse;width:100%;font-size:13px;background:#fff">
        <tr style="background:#eee"><th align="left" style="padding:6px 8px">Código</th><th align="left" style="padding:6px 8px">Origem</th><th align="left" style="padding:6px 8px">${rotuloQuando}</th><th align="left" style="padding:6px 8px">${rotuloEspera}</th><th></th></tr>
        ${linhas}
      </table>`)
    blocosTexto.push(
      `${info.titulo} (${doGrupo.length})\nO que fazer: ${info.oQueFazer}\n` +
        doGrupo
          .map(
            (l) =>
              `- ${l.codigo}${idsNovos.has(chaveDoLead(l)) ? ' [NOVO]' : ''} | ${l.origem} | ${porMensagem ? 'última mensagem' : 'chegou'} ${quandoDe(l)} | há ${formatarEspera(l.minutos_sem_atendimento)}`,
          )
          .join('\n'),
    )
  }

  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto">
    <div style="background:#C0392B;padding:16px;text-align:center"><h2 style="color:#fff;margin:0">Leads sem atendimento da Clara</h2></div>
    <div style="padding:20px 24px;background:#f9f9f9">
      <p style="margin:0">Varredura de ${escaparHtml(quando)} (horário de Brasília). Regra da loja: nenhum lead fica sem o atendimento da Clara.</p>
      ${blocosHtml.join('')}
      <p style="color:#555;font-size:12px;margin-top:20px">O link abre a conversa no painel (precisa estar logado). Este e-mail não traz nome nem telefone de cliente, por segurança (LGPD). O mesmo lead só gera novo e-mail depois de 2 horas; a varredura roda a cada 30 min.</p>
    </div>
    <div style="background:#1A1A1A;padding:12px;text-align:center"><p style="color:#888;font-size:12px;margin:0">Aviso automático do vigia de leads (vigia-leads-clara)</p></div>
  </div>`
  const texto = `Leads sem atendimento da Clara — varredura de ${quando} (Brasília)\n\n${blocosTexto.join('\n\n')}\n\nAbra pelo painel: ${SITE}/admin/conversas`
  return { assunto, html, texto }
}

// ---------------------------------------------------------------------------------------------
// WhatsApp da equipe (14/12/2026, decisão da Adriana: "avisos sobre leads devem ir sempre para o
// WhatsApp da equipe"). Fora da janela de 24 h a Meta só entrega MODELO aprovado, por isso o texto
// fixo fica no modelo `alerta_leads_sem_clara` (UTILITY, pt_BR) e aqui só se montam as variáveis.
// Texto do modelo (submetido pela Adriana no painel, botão "+ Novo Template"):
//   Alerta da Clara: {{1}} lead(s) sem atendimento há mais de 30 minutos ({{2}}). Códigos novos:
//   {{3}}. Abra o painel em carroeciamotors.com.br/admin/conversas e busque pelo código.
// Nenhuma variável leva nome, telefone ou texto do cliente.

export const TEMPLATE_WHATSAPP = 'alerta_leads_sem_clara'

const NOME_CURTO: Record<Categoria, [string, string]> = {
  sem_contato: ['sem contato', 'sem contato'],
  contato_nao_chegou: ['mensagem não chegou', 'mensagens não chegaram'],
  cliente_sem_resposta: ['cliente sem resposta', 'clientes sem resposta'],
  sem_telefone_sem_nota: ['sem telefone', 'sem telefone'],
}
const MAX_CODIGOS = 10

/** Variáveis {{1}}, {{2}} e {{3}} do modelo. Sem quebra de linha (a Meta recusa). */
export function montarParametrosWhatsapp(todos: LeadSemClara[], novos: LeadSemClara[]) {
  const ordem: Categoria[] = [
    'sem_contato',
    'contato_nao_chegou',
    'cliente_sem_resposta',
    'sem_telefone_sem_nota',
  ]
  const partes = ordem
    .map((cat) => {
      const n = todos.filter((l) => l.categoria === cat).length
      return n ? `${n} ${NOME_CURTO[cat][n === 1 ? 0 : 1]}` : ''
    })
    .filter(Boolean)
  const codigos = [...new Set(novos.map((l) => l.codigo))]
  const listaCodigos =
    codigos.slice(0, MAX_CODIGOS).join(', ') +
    (codigos.length > MAX_CODIGOS ? ` e mais ${codigos.length - MAX_CODIGOS}` : '')
  return [String(todos.length), partes.join(', '), listaCodigos || '-']
}

/** Como a mensagem chega no WhatsApp (para o ensaio mostrar). */
export function previaWhatsapp(parametros: string[]) {
  return `Alerta da Clara: ${parametros[0]} lead(s) sem atendimento há mais de 30 minutos (${parametros[1]}). Códigos novos: ${parametros[2]}. Abra o painel em carroeciamotors.com.br/admin/conversas e busque pelo código.`
}
