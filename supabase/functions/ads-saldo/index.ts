import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isFuncionarioAtivoOuInterno } from '../_shared/funcionario-auth.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { calcularSaldo, montarAviso, type ContaMeta } from './regras.ts'

// 23/12/2026 (Dryka aprovou a etapa 1 da Central de Campanhas): saldo da conta de anúncios da Meta.
// SÓ LEITURA na Meta (GET): nunca paga, nunca muda limite, nunca pausa nada.
//
// Dois jeitos de chamar:
// - Painel (funcionário logado): devolve o saldo para o cartão da aba Monitoramento.
// - Interno (x-internal-secret, cron diário): `{ avisar: true }` avisa no sino e no WhatsApp quando
//   falta menos de 1 dia de saldo (desde 24/12; antes 3 dias). Um aviso por dia, no máximo. `dry_run: true` só monta o aviso.
// Destinos do WhatsApp escolhidos pela Dryka em 23/12: o celular dela e o do Luiz.
// O WhatsApp só sai quando o modelo `aviso_saldo_anuncios` estiver APROVADO pela Meta; até lá, só o sino.
//
// REGRA PERMANENTE (Adriana): nunca usar a conta antiga "Ca - Carro e Cia" (act_515820120462587).

const META_API_BASE = 'https://graph.facebook.com/v20.0'
const CONTA_PROIBIDA = '515820120462587'
const TEMPLATE = 'aviso_saldo_anuncios'
const DESTINOS = ['5534984080220', '5534984080000']
const LOG_TIPO = 'aviso_saldo_anuncios'
const FUSO = 'America/Sao_Paulo'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function metaGet(token: string, endpoint: string, params: Record<string, string>) {
  const url = new URL(`${META_API_BASE}/${endpoint}`)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  url.searchParams.set('access_token', token)
  const res = await fetch(url.toString())
  const corpo = await res.json().catch(() => null)
  // Não devolve o corpo inteiro (pode ecoar parâmetros); só a mensagem de erro da Meta.
  if (!res.ok)
    throw new Error(`Meta ${res.status}: ${corpo?.error?.message ?? 'erro sem mensagem'}`)
  return corpo
}

/** Soma dos orçamentos diários ATIVOS: dos conjuntos, ou da campanha quando o orçamento é dela. */
async function orcamentoDiarioAtivo(token: string, conta: string): Promise<number> {
  const r = await metaGet(token, `act_${conta}/campaigns`, {
    fields: 'effective_status,daily_budget,adsets.limit(100){effective_status,daily_budget}',
    effective_status: JSON.stringify(['ACTIVE']),
    limit: '100',
  })
  let centavos = 0
  for (const c of r?.data ?? []) {
    if (c.effective_status !== 'ACTIVE') continue
    const conjuntos = (c.adsets?.data ?? []).filter((a: any) => a.effective_status === 'ACTIVE')
    if (conjuntos.length === 0) continue // campanha sem conjunto ativo não gasta
    if (Number(c.daily_budget) > 0) centavos += Number(c.daily_budget)
    else for (const a of conjuntos) centavos += Number(a.daily_budget) || 0
  }
  return centavos / 100
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!(await isFuncionarioAtivoOuInterno(req))) return unauthorizedResponse(corsHeaders)
  const interno = isInternalRequestAuthorized(req)

  try {
    const corpo = await req.json().catch(() => ({}))
    const token = Deno.env.get('META_ADS_TOKEN') ?? ''
    const conta = (Deno.env.get('META_AD_ACCOUNT_ID') ?? '').replace(/^act_/, '')
    if (!token || !conta) return json({ ok: false, error: 'Conta da Meta não configurada' }, 500)
    if (conta === CONTA_PROIBIDA) return json({ ok: false, error: 'Conta não permitida' }, 500)

    const [dados, orcamento] = await Promise.all([
      metaGet(token, `act_${conta}`, {
        fields: 'spend_cap,amount_spent,is_prepay_account,account_status,funding_source_details',
      }),
      orcamentoDiarioAtivo(token, conta),
    ])
    const saldo = calcularSaldo(dados as ContaMeta, orcamento)
    const lido_em = new Date().toISOString()

    // Painel: só o saldo. Aviso só pela chamada interna.
    if (!interno || !corpo?.avisar)
      return json({ ok: true, plataforma: 'meta', conta, lido_em, saldo })

    if (!saldo.alerta) return json({ ok: true, lido_em, saldo, aviso: 'nao_precisa' })
    const aviso = montarAviso(saldo)
    if (corpo.dry_run) return json({ ok: true, dry_run: true, lido_em, saldo, ...aviso })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // Um aviso por dia (data de Brasília).
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: FUSO })
    const { data: jaAvisou } = await supabase
      .from('marketing_logs')
      .select('id')
      .eq('tipo', LOG_TIPO)
      .gte('created_at', `${hoje}T03:00:00Z`)
      .limit(1)
    if (jaAvisou?.length) return json({ ok: true, lido_em, saldo, aviso: 'ja_avisado_hoje' })

    // usuario_id nulo = toda a equipe logada vê.
    const { error: erroSino } = await supabase.from('notificacoes').insert({
      usuario_id: null,
      tipo: 'saldo_anuncios',
      titulo: '💳 Saldo dos anúncios da Meta acabando',
      mensagem: aviso.sino,
    })
    if (erroSino) console.error('Falha ao gravar no sino:', erroSino.message)

    const whatsapp = await avisarWhatsApp(supabase, aviso.parametros)
    await supabase.from('marketing_logs').insert({
      tipo: LOG_TIPO,
      status: whatsapp.status,
      detalhes: { saldo, sino: !erroSino, ...whatsapp.detalhes },
    })
    return json({ ok: !erroSino, lido_em, saldo, aviso: 'enviado', whatsapp: whatsapp.status })
  } catch (err: any) {
    console.error('ads-saldo:', err)
    return json({ ok: false, error: String(err?.message ?? err).slice(0, 300) }, 500)
  }
})

/** Falha no WhatsApp não derruba o aviso: o sino já foi gravado. */
async function avisarWhatsApp(supabase: any, parametros: string[]) {
  const { data: modelo } = await supabase
    .from('whatsapp_templates')
    .select('status')
    .eq('nome', TEMPLATE)
    .maybeSingle()
  if (modelo?.status !== 'APPROVED') return { status: 'aguardando_modelo', detalhes: {} }

  const token = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')
  const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')
  if (!token || !phoneId) return { status: 'erro_envio', detalhes: { erro: 'sem credenciais' } }

  const envios: Record<string, string> = {}
  for (const destino of DESTINOS) {
    try {
      const res = await fetch(`${META_API_BASE}/${phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: destino,
          type: 'template',
          template: {
            name: TEMPLATE,
            language: { code: 'pt_BR' },
            components: [
              { type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) },
            ],
          },
        }),
      })
      // Guarda só o final do número no registro.
      envios[`…${destino.slice(-4)}`] = res.ok ? 'aceito_meta' : `recusado_meta_${res.status}`
    } catch {
      envios[`…${destino.slice(-4)}`] = 'erro_envio'
    }
  }
  const todos = Object.values(envios)
  const status = todos.every((s) => s === 'aceito_meta') ? 'aceito_meta' : 'parcial_ou_erro'
  return { status, detalhes: { envios } }
}
