import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import PostalMime from 'npm:postal-mime@2.4.4'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { extrairLeadDoEmail, htmlParaTexto, portalDoRemetente } from '../_shared/portais-email.ts'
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

const JANELA_HORAS = 6
const MAX_POR_CAIXA = 60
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

interface Contagem {
  lidos: number
  de_portal: number
  novos: number
  reaproveitados: number
  ja_processados: number
  erros: number
  aviso?: string
}

async function lerCaixa(supabase: any, caixa: Caixa, dryRun: boolean): Promise<Contagem> {
  const c: Contagem = {
    lidos: 0,
    de_portal: 0,
    novos: 0,
    reaproveitados: 0,
    ja_processados: 0,
    erros: 0,
  }
  const senha = Deno.env.get(caixa.senha_secret)
  if (!senha) return { ...c, aviso: `falta o segredo ${caixa.senha_secret}` }
  const portaisLigados = new Set(caixa.portais ?? ['napista', 'webmotors', 'olx'])

  const imap = await Imap.abrir(caixa.servidor, caixa.porta ?? 993)
  const inicio = Date.now()
  const limite = Date.now() - JANELA_HORAS * 3600_000
  try {
    await imap.comando(`LOGIN ${aspas(caixa.email)} ${aspas(senha)}`)
    await imap.comando('EXAMINE INBOX') // só leitura

    const ontem = new Date(Date.now() - 24 * 3600_000)
    const busca = await imap.comando(`UID SEARCH SINCE ${dataImap(ontem)}`)
    const uids = busca.linhas
      .filter((l) => l.startsWith('* SEARCH'))
      .flatMap((l) => l.slice(8).trim().split(/\s+/))
      .map(Number)
      .filter((u) => u > 0)
      .sort((a, b) => b - a) // mais novos primeiro
      .slice(0, MAX_POR_CAIXA)

    for (const uid of uids) {
      if (Date.now() - inicio > PRAZO_CAIXA_MS) break
      c.lidos++

      // 1º passo, barato: só data, remetente e Message-ID.
      const h = await imap.comando(
        `UID FETCH ${uid} (INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM MESSAGE-ID)])`,
      )
      const dataTxt = h.linhas.join(' ').match(/INTERNALDATE "([^"]+)"/)?.[1]
      const recebido = dataTxt ? new Date(dataTxt.replace(/^(\d+)-(\w+)-(\d+)/, '$2 $1 $3')) : null
      if (!recebido || isNaN(recebido.getTime()) || recebido.getTime() < limite) continue
      const cab = h.literais.length ? dec.decode(h.literais[0]) : ''
      const portal = portalDoRemetente(cabecalho(cab, 'From'))
      if (!portal || !portaisLigados.has(portal)) continue
      c.de_portal++

      const messageId =
        cabecalho(cab, 'Message-ID') || `${caixa.email}:${uid}:${recebido.getTime()}`
      const chave = `email:${messageId}`
      const { data: jaTem } = await supabase
        .from('portal_leads_recebidos')
        .select('id')
        .eq('chave', chave)
        .maybeSingle()
      if (jaTem) {
        c.ja_processados++
        continue
      }

      // 2º passo: o e-mail inteiro, só dos que interessam.
      const r = await imap.comando(`UID FETCH ${uid} (BODY.PEEK[])`)
      if (!r.literais.length) continue
      const msg = await PostalMime.parse(r.literais[0])
      const texto = msg.text || htmlParaTexto(msg.html ?? '')
      const lead = extrairLeadDoEmail(portal, msg.subject ?? '', texto, [caixa.email])
      if (dryRun) continue

      const res = await registrarLeadPortal(supabase, {
        chave,
        origem: portal,
        nome: lead.nome,
        telefone: lead.telefone,
        email: lead.email,
        veiculoInteresse: lead.veiculo,
        observacao: `Lead recebido por e-mail do portal ${portal}.`,
      })
      if (res.status === 'novo') c.novos++
      else if (res.status === 'reaproveitado') c.reaproveitados++
      else if (res.status === 'ja_processado') c.ja_processados++
      else {
        c.erros++
        console.error(`[portais-email-leads] ${portal} uid ${uid}: ${res.erro}`)
      }
    }
    return c
  } finally {
    await imap.fechar()
  }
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
      resultado[nome] = await lerCaixa(supabase, caixa, dryRun)
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e).slice(0, 200)
      console.error(`[portais-email-leads] ${nome}: ${msg}`)
      resultado[nome] = { erro: msg }
    }
  }

  return json({ ok: true, dry_run: dryRun, resultado })
})
