import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import PostalMime from 'npm:postal-mime@2.4.4'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import {
  dominioDoRemetente,
  htmlParaTexto,
  portalDoRemetente,
  resumoDoDescartado,
  triarEmailPortal,
} from '../_shared/portais-email.ts'
import { registrarLeadPortal } from '../_shared/lead-portal.ts'

// Leads dos portais por e-mail (07/12/2026, Fase 1 do plano de paridade com a Skalo,
// docs/plano-paridade-skalo.md). A Skalo lê por IMAP as caixas de e-mail da loja onde
// NaPista, Webmotors e OLX mandam os leads; esta function lê as MESMAS caixas e cria os leads
// aqui no CRM, para a equipe continuar trabalhando quando a Skalo for cancelada.
//
// SÓ LEITURA na caixa: abre com EXAMINE e baixa com BODY.PEEK. Nada é marcado como lido,
// movido ou apagado — a Skalo e a Nina continuam lendo as mesmas caixas na transição.
//
// Chamada pelo cron do banco com `x-internal-secret`. `{ "dry_run": true }` lê e conta, sem criar
// lead nem registrar nada (teste).
//
// Configuração (segredos da Edge Function, cadastrados pela Adriana — nunca no código):
//   PORTAIS_IMAP_CAIXAS = [{"email":"...","servidor":"imap.gmail.com","porta":993,
//                          "senha_secret":"PORTAIS_IMAP_SENHA_1","portais":["napista","webmotors","olx"]}]
//   PORTAIS_IMAP_SENHA_1 = senha de app da caixa
// Sem ponto de partida guardado: olha os e-mails das últimas JANELA_HORAS horas e a tabela
// portal_leads_recebidos impede processar o mesmo e-mail duas vezes. Por isso, ao ligar, só
// entram leads recentes — o histórico não é importado.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-internal-secret',
}

// Janela de 48 h (era 6 h, 10/12/2026): se a leitura ficar parada por algumas horas (queda de rede,
// caixa fora do ar), os e-mails desse período ainda são lidos na volta. O mesmo e-mail nunca vira
// lead duas vezes: a chave dele em portal_leads_recebidos barra. O SEARCH do IMAP só entende data
// (sem hora); por isso busca 24 h a mais e o corte por hora vem do INTERNALDATE de cada e-mail.
const JANELA_HORAS = 48
const MAX_POR_CAIXA = 150
const PRAZO_CAIXA_MS = 40_000

interface Caixa {
  email: string
  servidor: string
  porta?: number
  senha_secret: string
  portais?: string[]
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

// ---------- IMAP mínimo, só leitura (mesmo desenho do leitor da Nina) ----------

const enc = new TextEncoder()
const dec = new TextDecoder()

class Imap {
  private buf = new Uint8Array(0)
  private n = 0
  private constructor(private conn: Deno.TlsConn) {}

  static async abrir(host: string, porta: number): Promise<Imap> {
    const imap = new Imap(await Deno.connectTls({ hostname: host, port: porta }))
    const saudacao = await imap.linha()
    if (!saudacao.startsWith('* OK')) throw new Error('servidor IMAP não respondeu OK')
    return imap
  }

  private async encher(): Promise<void> {
    const pedaco = new Uint8Array(64 * 1024)
    const lidos = await this.conn.read(pedaco)
    if (lidos === null) throw new Error('conexão IMAP fechada')
    const novo = new Uint8Array(this.buf.length + lidos)
    novo.set(this.buf)
    novo.set(pedaco.subarray(0, lidos), this.buf.length)
    this.buf = novo
  }

  private async linha(): Promise<string> {
    for (;;) {
      const i = this.buf.findIndex((b, k) => b === 10 && k > 0 && this.buf[k - 1] === 13)
      if (i >= 0) {
        const l = dec.decode(this.buf.subarray(0, i - 1))
        this.buf = this.buf.subarray(i + 1)
        return l
      }
      await this.encher()
    }
  }

  private async bytes(qtd: number): Promise<Uint8Array> {
    while (this.buf.length < qtd) await this.encher()
    const out = this.buf.slice(0, qtd)
    this.buf = this.buf.subarray(qtd)
    return out
  }

  /** Envia um comando e devolve as linhas não marcadas e os blocos literais da resposta. */
  async comando(cmd: string): Promise<{ linhas: string[]; literais: Uint8Array[] }> {
    const tag = `C${++this.n}`
    await this.conn.write(enc.encode(`${tag} ${cmd}\r\n`))
    const linhas: string[] = []
    const literais: Uint8Array[] = []
    for (;;) {
      const l = await this.linha()
      if (l.startsWith(`${tag} `)) {
        if (!l.startsWith(`${tag} OK`)) {
          // Nunca devolve o comando (o LOGIN tem a senha), só a resposta do servidor.
          throw new Error(`IMAP recusou: ${l.slice(tag.length + 1, 120)}`)
        }
        return { linhas, literais }
      }
      linhas.push(l)
      const lit = l.match(/\{(\d+)\}$/)
      if (lit) literais.push(await this.bytes(Number(lit[1])))
    }
  }

  async fechar() {
    try {
      await this.comando('LOGOUT')
    } catch {
      /* ignora */
    }
    try {
      this.conn.close()
    } catch {
      /* ignora */
    }
  }
}

const aspas = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

const MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dataImap = (d: Date) => `${d.getUTCDate()}-${MESES[d.getUTCMonth()]}-${d.getUTCFullYear()}`

function cabecalho(bruto: string, nome: string): string {
  const m = bruto.match(new RegExp(`^${nome}:\\s*([\\s\\S]*?)\\r?\\n(?![ \\t])`, 'im'))
  return m ? m[1].replace(/\r?\n[ \t]+/g, ' ').trim() : ''
}

// ---------- leitura de uma caixa ----------

interface ContagemPortal {
  vistos: number
  novos: number
  reaproveitados: number
  ja_processados: number
  ignorados: number
  erros: number
}

interface Contagem {
  lidos: number
  de_portal: number
  novos: number
  reaproveitados: number
  ja_processados: number
  ignorados: number
  erros: number
  /** E-mails de portal separados por portal (olx, napista, webmotors...). */
  por_portal: Record<string, ContagemPortal>
  /** Remetentes que não viraram portal (domínio -> quantos). Mostra também portal desligado na caixa. */
  outros_remetentes: Record<string, number>
  /** Só no ensaio: o que cada e-mail de portal seria. Sem nome, telefone nem e-mail de cliente. */
  amostra?: unknown[]
  aviso?: string
}

const contagemVazia = (): ContagemPortal => ({
  vistos: 0,
  novos: 0,
  reaproveitados: 0,
  ja_processados: 0,
  ignorados: 0,
  erros: 0,
})

function maiores(mapa: Record<string, number>, n: number): Record<string, number> {
  return Object.fromEntries(
    Object.entries(mapa)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n),
  )
}

// O e-mail ignorado também fica registrado, para não ser baixado de novo a cada rodada (a janela é
// de 48 h). A tabela só aceita os status processando/novo/reaproveitado/erro (check do banco), então
// ele entra como 'erro' com o texto "ignorado: <motivo>", sem lead, e não é tentado de novo.
// 12/12/2026: o assunto (com o nome do cliente mascarado) passa a ficar junto do motivo. Antes só ficava
// "sem telefone nem e-mail do cliente", e 31 e-mails da OLX foram descartados sem dar para saber se
// eram leads de verdade ou só avisos do portal.
const assuntoMascarado = (assunto: string) =>
  assunto.replace(/^.+?(\s+(?:está|esta)\s+interessad)/i, '…$1').slice(0, 70)

async function registrarIgnorado(
  supabase: any,
  chave: string,
  portal: string,
  motivo: string,
  assunto: string,
  resumo = '',
) {
  const { error } = await supabase.from('portal_leads_recebidos').upsert(
    {
      chave,
      origem: portal,
      status: 'erro',
      // O resumo vem antes do assunto para não ser cortado pelo limite de 300 caracteres.
      erro: `ignorado: ${motivo}${resumo ? ` | resumo: ${resumo}` : ''} | assunto: ${assuntoMascarado(assunto)}`.slice(
        0,
        300,
      ),
    },
    { onConflict: 'chave', ignoreDuplicates: true },
  )
  if (error) console.error(`[portais-email-leads] registrar ignorado: ${error.message}`)
}

async function lerCaixa(
  supabase: any,
  caixa: Caixa,
  dryRun: boolean,
  reanalisar: boolean,
  estruturaDe: string | null = null,
): Promise<Contagem> {
  const c: Contagem = {
    lidos: 0,
    de_portal: 0,
    novos: 0,
    reaproveitados: 0,
    ja_processados: 0,
    ignorados: 0,
    erros: 0,
    por_portal: {},
    outros_remetentes: {},
  }
  const doPortal = (p: string) => (c.por_portal[p] ??= contagemVazia())
  const amostra: unknown[] = []
  if (dryRun) c.amostra = amostra
  const senha = Deno.env.get(caixa.senha_secret)
  if (!senha) return { ...c, aviso: `falta o segredo ${caixa.senha_secret}` }
  const portaisLigados = new Set(caixa.portais ?? ['napista', 'webmotors', 'olx'])

  const imap = await Imap.abrir(caixa.servidor, caixa.porta ?? 993)
  const inicio = Date.now()
  const limite = Date.now() - JANELA_HORAS * 3600_000
  try {
    await imap.comando(`LOGIN ${aspas(caixa.email)} ${aspas(senha)}`)
    await imap.comando('EXAMINE INBOX') // só leitura

    const desde = new Date(Date.now() - (JANELA_HORAS + 24) * 3600_000)
    const busca = await imap.comando(`UID SEARCH SINCE ${dataImap(desde)}`)
    const uids = busca.linhas
      .filter((l) => l.startsWith('* SEARCH'))
      .flatMap((l) => l.slice(8).trim().split(/\s+/))
      .map(Number)
      .filter((u) => u > 0)
      .sort((a, b) => b - a) // mais novos primeiro
      .slice(0, MAX_POR_CAIXA)

    c.lidos = uids.length

    // 1º passo, barato e EM LOTE: data, remetente e Message-ID de vários e-mails numa ida só ao
    // servidor. Antes era uma ida por e-mail, e os já processados (os mais novos vêm primeiro)
    // gastavam o prazo e os e-mails mais antigos ainda sem registro nunca eram alcançados.
    const cabecalhos: { uid: number; recebido: Date; cab: string }[] = []
    for (let i = 0; i < uids.length; i += 50) {
      const lote = uids.slice(i, i + 50)
      const h = await imap.comando(
        `UID FETCH ${lote.join(',')} (UID INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM MESSAGE-ID)])`,
      )
      // Cada bloco literal pertence à linha que termina em {n}; o UID e a data estão nessa linha
      // ou na seguinte (o servidor pode mandar os itens em ordem diferente).
      let k = 0
      h.linhas.forEach((l, idx) => {
        if (!/\{\d+\}$/.test(l)) return
        const meta = `${l} ${h.linhas[idx + 1] ?? ''}`
        const uid = Number(meta.match(/UID (\d+)/)?.[1])
        const dataTxt = meta.match(/INTERNALDATE "([^"]+)"/)?.[1]
        const recebido = dataTxt
          ? new Date(dataTxt.replace(/^(\d+)-(\w+)-(\d+)/, '$2 $1 $3'))
          : null
        const literal = h.literais[k++]
        if (uid && recebido && !isNaN(recebido.getTime()) && literal) {
          cabecalhos.push({ uid, recebido, cab: dec.decode(literal) })
        }
      })
    }

    // Separa o que é de portal (e entra na janela) do resto, e monta a chave de cada e-mail.
    const candidatos: {
      uid: number
      portal: NonNullable<ReturnType<typeof portalDoRemetente>>
      p: ContagemPortal
      chave: string
    }[] = []
    for (const { uid, recebido, cab } of cabecalhos.sort((a, b) => b.uid - a.uid)) {
      if (recebido.getTime() < limite) continue
      const remetente = cabecalho(cab, 'From')
      const portal = portalDoRemetente(remetente)
      if (!portal || !portaisLigados.has(portal)) {
        // Conta por domínio quem mais manda e-mail que não virou portal. Se um portal aparecer
        // aqui como "desligado na caixa", falta incluí-lo em `portais` no segredo da caixa.
        const dominio = dominioDoRemetente(remetente) || '(sem remetente)'
        const rotulo = portal ? `${dominio} (portal ${portal} desligado na caixa)` : dominio
        c.outros_remetentes[rotulo] = (c.outros_remetentes[rotulo] ?? 0) + 1
        continue
      }
      c.de_portal++
      const p = doPortal(portal)
      p.vistos++

      const messageId =
        cabecalho(cab, 'Message-ID') || `${caixa.email}:${uid}:${recebido.getTime()}`
      candidatos.push({ uid, portal, p, chave: `email:${messageId}` })
    }

    // Uma única consulta ao banco para saber quais já foram tratados (antes: uma por e-mail).
    const existentes = new Set<string>()
    for (let i = 0; i < candidatos.length; i += 100) {
      const { data } = await supabase
        .from('portal_leads_recebidos')
        .select('chave')
        .in(
          'chave',
          candidatos.slice(i, i + 100).map((x) => x.chave),
        )
      for (const linha of data ?? []) existentes.add(linha.chave)
    }

    for (const { uid, portal, p, chave } of candidatos) {
      const jaTem = existentes.has(chave)
      // No ensaio com `reanalisar`, relê também os já processados (só para conferir a leitura).
      if (jaTem && !(dryRun && reanalisar)) {
        c.ja_processados++
        p.ja_processados++
        continue
      }
      if (Date.now() - inicio > PRAZO_CAIXA_MS) break

      // 2º passo: o e-mail inteiro, só dos que interessam.
      const r = await imap.comando(`UID FETCH ${uid} (BODY.PEEK[])`)
      if (!r.literais.length) continue
      const msg = await PostalMime.parse(r.literais[0])
      const assunto = msg.subject ?? ''
      const textoPlano = msg.text || ''
      const textoHtml = msg.html ? htmlParaTexto(msg.html) : ''
      let triagem = triarEmailPortal(portal, assunto, textoPlano || textoHtml, [caixa.email])
      // Se o texto puro não trouxe o contato, tenta a versão em HTML do mesmo e-mail.
      if (triagem.tipo === 'ignorar' && textoPlano && textoHtml) {
        triagem = triarEmailPortal(portal, assunto, textoHtml, [caixa.email])
      }

      if (dryRun) {
        if (amostra.length < 25) {
          amostra.push({
            portal,
            decisao: triagem.tipo,
            motivo: triagem.tipo === 'ignorar' ? triagem.motivo : undefined,
            achou: {
              nome: !!triagem.lead.nome,
              telefone: !!triagem.lead.telefone,
              email: !!triagem.lead.email,
              veiculo: !!triagem.lead.veiculo,
              // Só sim/não: o texto do cliente nunca vai para a amostra.
              mensagem: !!triagem.lead.mensagem,
            },
            ja_processado: jaTem,
            // O assunto do NaPista traz o nome do cliente ("Fulano está interessado..."): mascara.
            assunto: assuntoMascarado(assunto),
            // Só no ensaio com `estrutura`: os rótulos das linhas do e-mail, SEM os valores, para
            // ajustar a leitura sem expor dado do cliente.
            estrutura:
              portal === estruturaDe ? estruturaMascarada(textoPlano || textoHtml) : undefined,
          })
        }
        continue
      }

      if (triagem.tipo === 'ignorar') {
        c.ignorados++
        p.ignorados++
        await registrarIgnorado(
          supabase,
          chave,
          portal,
          triagem.motivo,
          assunto,
          resumoDoDescartado(textoPlano || textoHtml, triagem.lead, [caixa.email]),
        )
        continue
      }

      // 18/12/2026 (Dryka): o e-mail de AVISO de chat da OLX não cria mais lead. Ele não traz
      // telefone nem o texto do cliente, e o chat da OLX já chega pela API (olx-chat-webhook) com o
      // cliente e a mensagem; o aviso virava uma cópia sem contato (caso de 15/12).
      // Proteção para nada ficar faltando: só ignora se o chat pela API deu sinal de vida nas
      // últimas 24 h. Se não chegou nada pela API, o aviso continua criando o lead como antes.
      if (triagem.tipo === 'aviso_chat') {
        const desde = new Date(Date.now() - 24 * 3600_000).toISOString()
        const { count: chatsApi } = await supabase
          .from('portal_leads_recebidos')
          .select('id', { count: 'exact', head: true })
          .like('chave', 'olx-chat:%')
          .gte('created_at', desde)
        if ((chatsApi ?? 0) > 0) {
          c.ignorados++
          p.ignorados++
          await registrarIgnorado(
            supabase,
            chave,
            portal,
            'aviso de chat da OLX (o cliente chega pelo chat da OLX via API)',
            assunto,
          )
          continue
        }
        console.warn(
          '[portais-email-leads] aviso de chat da OLX sem nada do chat pela API em 24 h: lead criado pelo e-mail',
        )
      }

      const { lead } = triagem
      const chat = triagem.tipo === 'aviso_chat'
      const res = await registrarLeadPortal(supabase, {
        permitirSemContato: chat,
        chave,
        origem: portal,
        nome: lead.nome,
        telefone: lead.telefone,
        email: lead.email,
        veiculoInteresse: lead.veiculo,
        externalId: triagem.tipo === 'lead' ? triagem.externalId : null,
        // 17/12/2026: a mensagem do cliente vem PRIMEIRO, porque a ficha que a Clara lê corta as
        // observações em 300 caracteres.
        observacao: chat
          ? 'Cliente escreveu no chat da OLX. O aviso não traz telefone nem e-mail: responder pelo app ou site da OLX.'
          : `${lead.mensagem ? `Mensagem do cliente no ${nomePortal(portal)}: ${lead.mensagem}\n` : ''}Lead recebido por e-mail do portal ${portal}.${triagem.tipo === 'lead' && triagem.nota ? ` ${triagem.nota}` : ''}`,
      })
      // 17/12/2026 (Dryka): a mensagem também aparece na conversa (Conversador) como NOTA INTERNA,
      // não como mensagem do cliente: ela veio do portal, não do WhatsApp, e não abre a janela de 24 h.
      // Sem nota repetida: se a mesma mensagem já está numa nota do lead (ex.: o mesmo cliente veio
      // pela API do chat da OLX ou da NaPista e também por e-mail), não grava de novo.
      let mensagemJaNaConversa = false
      if (lead.mensagem && res.status === 'reaproveitado') {
        const { data: notas } = await supabase
          .from('conversation_history')
          .select('message_text')
          .eq('lead_id', res.leadId)
          .eq('sender', 'internal_note')
          .order('created_at', { ascending: false })
          .limit(50)
        const trecho = lead.mensagem.slice(0, 200)
        mensagemJaNaConversa = (notas ?? []).some((n) => (n.message_text ?? '').includes(trecho))
      }
      if (
        lead.mensagem &&
        !mensagemJaNaConversa &&
        (res.status === 'novo' || res.status === 'reaproveitado')
      ) {
        const { error: erroNota } = await supabase.from('conversation_history').insert({
          lead_id: res.leadId,
          sender: 'internal_note',
          message_text: `Mensagem do cliente no ${nomePortal(portal)} (veio por e-mail do portal, não pelo WhatsApp): ${lead.mensagem}`,
        })
        if (erroNota) console.error('[portais-email-leads] nota da mensagem:', erroNota.message)
      }
      if (res.status === 'novo') {
        c.novos++
        p.novos++
      } else if (res.status === 'reaproveitado') {
        c.reaproveitados++
        p.reaproveitados++
      } else if (res.status === 'ja_processado') {
        c.ja_processados++
        p.ja_processados++
      } else {
        c.erros++
        p.erros++
        console.error(`[portais-email-leads] ${portal} uid ${uid}: ${res.erro}`)
      }
    }
    c.outros_remetentes = maiores(c.outros_remetentes, 15)
    return c
  } finally {
    await imap.fechar()
  }
}

/**
 * Estrutura do e-mail sem dado do cliente: cada linha vira "Rótulo: [n caract.]" (rótulo com
 * números trocados por #) ou "[texto n caract.]". Usada só no ensaio, para ajustar a leitura.
 */
function estruturaMascarada(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 80)
    .map((l) => {
      const m = l.match(/^([^:]{1,40}):\s*(.*)$/)
      // Rótulo com @ ou com mais de 4 palavras pode ser dado do cliente: mascara também.
      if (m && !m[1].includes('@') && m[1].trim().split(/\s+/).length <= 4) {
        return `${m[1].replace(/\d/g, '#')}: [${m[2].length} caract.]`
      }
      return `[texto ${l.length} caract.]`
    })
}

const NOMES_PORTAL: Record<string, string> = {
  napista: 'NaPista',
  webmotors: 'Webmotors',
  olx: 'OLX',
  mercadolivre: 'Mercado Livre',
}
function nomePortal(portal: string): string {
  return NOMES_PORTAL[portal] ?? portal
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const corpo = await req.json().catch(() => ({}))
  const dryRun = corpo?.dry_run === true
  // Só vale no ensaio: relê também os e-mails já processados, sem gravar nada.
  const reanalisar = dryRun && corpo?.reanalisar === true
  // Só vale no ensaio: devolve a estrutura mascarada dos e-mails deste portal (ex.: "webmotors").
  const estruturaDe =
    dryRun && typeof corpo?.estrutura === 'string' ? String(corpo.estrutura) : null

  let caixas: Caixa[] = []
  try {
    caixas = JSON.parse(Deno.env.get('PORTAIS_IMAP_CAIXAS') || '[]')
  } catch {
    return json({ error: 'PORTAIS_IMAP_CAIXAS não é um JSON válido' }, 500)
  }
  if (!caixas.length) return json({ ok: true, aviso: 'nenhuma caixa configurada' })

  const resultado: Record<string, unknown> = {}
  for (const [i, caixa] of caixas.entries()) {
    // A resposta identifica a caixa pela posição, sem repetir o endereço.
    const nome = `caixa_${i + 1}`
    try {
      const contagem = await lerCaixa(supabase, caixa, dryRun, reanalisar, estruturaDe)
      resultado[nome] = contagem
      // Rastro por rodada, só quando algo aconteceu (criou, reaproveitou, ignorou ou deu erro):
      // responde "o que chegou de cada portal?" nos logs, sem encher de linhas a cada 5 minutos.
      const aconteceu = Object.values(contagem.por_portal).some(
        (p) => p.novos + p.reaproveitados + p.ignorados + p.erros > 0,
      )
      if (!dryRun && aconteceu) {
        console.log(
          `[portais-email-leads] ${nome} resumo: ${JSON.stringify({ por_portal: contagem.por_portal, outros_remetentes: contagem.outros_remetentes })}`,
        )
      }
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 200)
      console.error(`[portais-email-leads] ${nome}: ${msg}`)
      resultado[nome] = { erro: msg }
    }
  }

  return json({ ok: true, dry_run: dryRun, resultado })
})
