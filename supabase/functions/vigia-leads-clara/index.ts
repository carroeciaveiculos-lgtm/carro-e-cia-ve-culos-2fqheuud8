import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import {
  chaveDoLead,
  montarEmail,
  montarParametrosWhatsapp,
  previaWhatsapp,
  REPETIR_APOS_MS,
  separarNovos,
  TEMPLATE_WHATSAPP,
  type LeadSemClara,
} from './aviso.ts'

// 13/12/2026 (autorizado pela Adriana: "autorizo 4"). Regra dela: a Clara é a SDR 24 h e NENHUM
// lead pode ficar sem o atendimento dela. Chamada pelo cron `vigia-leads-clara-cron-job` a cada
// 30 min com `x-internal-secret`. Pergunta ao banco (`leads_sem_clara_verificar()`, só leitura)
// quais leads estão sem atendimento e avisa quando aparece lead novo nela (o mesmo lead só volta
// a disparar aviso depois de 2 h).
//
// 14/12/2026 (decisão da Adriana): aviso sobre lead vai SEMPRE para o WhatsApp da equipe, pelo
// modelo aprovado `alerta_leads_sem_clara` (aparelho da equipe de vendas, o mesmo do aviso de lead
// novo). Só se a Meta recusar (modelo ainda não aprovado, pagamento etc.) cai no e-mail de alertas
// do sistema (`ALERTA_EMAILS`), para a falha não passar calada.
//
// NASCE DESLIGADA: só envia com o segredo `VIGIA_LEADS_CLARA=ativo`. Sem ele, ou com
// `{ "ensaio": true }`, devolve o que seria enviado e NÃO envia nem grava nada.
// Nenhum aviso leva nome, telefone nem texto de conversa (ver aviso.ts).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const PORTAL_LOG = 'vigia_leads_clara'
const REMETENTE = 'Carro e Cia Veículos <vendas@carroeciamotors.com.br>'
// Aparelho da equipe de vendas (CLAUDE.md, 12/12/2026): o mesmo destino do aviso de lead novo.
const DESTINOS_WHATSAPP = ['5534997150409']

async function enviarWhatsapp(parametros: string[]) {
  const token = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')
  const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')
  if (!token || !phoneId) return [{ destino_final: '-', ok: false, http: 0, erro: 'credenciais' }]
  const resultados = []
  for (const to of DESTINOS_WHATSAPP) {
    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: TEMPLATE_WHATSAPP,
          language: { code: 'pt_BR' },
          components: [
            { type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) },
          ],
        },
      }),
    })
    const corpo = await res.text()
    if (!res.ok) console.error('vigia-leads-clara: Meta recusou', res.status, corpo)
    resultados.push({
      destino_final: to.slice(-4),
      ok: res.ok,
      http: res.status,
      erro: res.ok ? null : corpo.slice(0, 300),
    })
  }
  return resultados
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const corpoReq = await req.json().catch(() => ({}))
    const ligado = (Deno.env.get('VIGIA_LEADS_CLARA') ?? '').trim().toLowerCase() === 'ativo'
    const ensaio = corpoReq?.ensaio === true || !ligado

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: verificacao, error: erroVerif } = await supabase.rpc('leads_sem_clara_verificar')
    if (erroVerif) throw new Error(`Falha ao verificar os leads: ${erroVerif.message}`)

    const todos: LeadSemClara[] = verificacao?.leads ?? []
    const resumo = { total: todos.length, por_categoria: verificacao?.por_categoria ?? {} }
    if (todos.length === 0) return json({ ok: true, ensaio, ...resumo })

    // Repetição: lead já avisado nas últimas 2 h (mesma categoria) não dispara aviso sozinho.
    const desde = new Date(Date.now() - REPETIR_APOS_MS).toISOString()
    const { data: avisos, error: erroLog } = await supabase
      .from('logs_integracao')
      .select('payload_erro')
      .eq('portal', PORTAL_LOG)
      .eq('status', 'aviso_enviado')
      .gte('created_at', desde)
    if (erroLog) throw new Error(`Falha ao ler avisos anteriores: ${erroLog.message}`)
    const jaAvisadas = new Set<string>(
      (avisos ?? []).flatMap((l: any) =>
        Array.isArray(l.payload_erro?.chaves) ? l.payload_erro.chaves : [],
      ),
    )
    const novos = separarNovos(todos, jaAvisadas)
    if (novos.length === 0) {
      return json({ ok: true, ensaio, ...resumo, novos: 0, motivo: 'ja_avisado_ha_menos_de_2h' })
    }

    const parametros = montarParametrosWhatsapp(todos, novos)
    const previa = previaWhatsapp(parametros)

    if (ensaio) {
      return json({
        ok: true,
        ensaio: true,
        ligado,
        ...resumo,
        novos: novos.length,
        template: TEMPLATE_WHATSAPP,
        whatsapp_destinos: DESTINOS_WHATSAPP.map((d) => d.slice(-4)),
        previa,
      })
    }

    // Todos os leads da lista ficam registrados como avisados (e não só os novos), para a lista
    // inteira não voltar a cada 30 min por causa de um único lead novo.
    const registro = { chaves: todos.map(chaveDoLead), novos: novos.length, ...resumo }

    const whatsapp = await enviarWhatsapp(parametros)
    if (whatsapp.every((r) => r.ok)) {
      await supabase.from('logs_integracao').insert({
        portal: PORTAL_LOG,
        status: 'aviso_enviado',
        payload_erro: { ...registro, canal: 'whatsapp', whatsapp },
      })
      return json({ ok: true, enviado: true, canal: 'whatsapp', ...resumo, novos: novos.length })
    }

    // Reserva: o WhatsApp falhou. Manda o e-mail de alertas do sistema para a falha não ficar calada.
    const { assunto, html, texto } = montarEmail(todos, novos)
    const destinos = (Deno.env.get('ALERTA_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean)
    const chave = Deno.env.get('RESEND_API_KEY')
    let email: { ok: boolean; http?: number; motivo?: string } = {
      ok: false,
      motivo: 'sem_destino_ou_chave',
    }
    if (chave && destinos.length > 0) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
        body: JSON.stringify({
          from: REMETENTE,
          to: destinos,
          subject: `${assunto} (WhatsApp da equipe falhou)`,
          html,
          text: texto,
        }),
      })
      email = { ok: res.ok, http: res.status }
    }
    await supabase.from('logs_integracao').insert({
      portal: PORTAL_LOG,
      // Avisado por e-mail conta como avisado (não repete a cada 30 min); sem nenhum canal, não.
      status: email.ok ? 'aviso_enviado' : 'aviso_nao_enviado',
      payload_erro: { ...registro, canal: email.ok ? 'email_reserva' : 'nenhum', whatsapp, email },
    })
    return json({ ok: false, erro: 'whatsapp_falhou', whatsapp, email, ...resumo }, 502)
  } catch (err) {
    console.error('vigia-leads-clara:', err)
    return json({ ok: false, erro: (err as Error).message }, 500)
  }
})
