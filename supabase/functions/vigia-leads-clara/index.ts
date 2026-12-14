import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import {
  chaveDoLead,
  montarEmail,
  REPETIR_APOS_MS,
  separarNovos,
  type LeadSemClara,
} from './aviso.ts'

// 13/12/2026 (autorizado pela Adriana: "autorizo 4"). Regra dela: a Clara é a SDR 24 h e NENHUM
// lead pode ficar sem o atendimento dela. Chamada pelo cron `vigia-leads-clara-cron-job` a cada
// 30 min com `x-internal-secret`. Pergunta ao banco (`leads_sem_clara_verificar()`, só leitura)
// quais leads estão sem atendimento e manda UM e-mail com a lista quando aparece lead novo nela
// (o mesmo lead só volta a disparar e-mail depois de 2 h).
//
// NASCE DESLIGADA: só envia com o segredo `VIGIA_LEADS_CLARA=ativo`. Sem ele, ou com
// `{ "ensaio": true }`, devolve o que seria enviado e NÃO envia nem grava nada.
// Destino: o mesmo `ALERTA_EMAILS` do vigia de saúde (fora do código: repositório público).
// O e-mail não leva nome, telefone nem texto de conversa (ver aviso.ts).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const PORTAL_LOG = 'vigia_leads_clara'
const REMETENTE = 'Carro e Cia Veículos <vendas@carroeciamotors.com.br>'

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

    // Repetição: lead já avisado nas últimas 2 h (mesma categoria) não dispara e-mail sozinho.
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

    const { assunto, html, texto } = montarEmail(todos, novos)
    const destinos = (Deno.env.get('ALERTA_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean)

    if (ensaio) {
      return json({
        ok: true,
        ensaio: true,
        ligado,
        ...resumo,
        novos: novos.length,
        assunto,
        texto,
        destinos_configurados: destinos.length,
      })
    }

    // Todos os leads da lista ficam registrados como avisados (e não só os novos), para a lista
    // inteira não voltar a cada 30 min por causa de um único lead novo.
    const registro = {
      chaves: todos.map(chaveDoLead),
      novos: novos.length,
      ...resumo,
    }

    const chave = Deno.env.get('RESEND_API_KEY')
    if (!chave || destinos.length === 0) {
      const motivo = !chave ? 'RESEND_API_KEY não configurada' : 'ALERTA_EMAILS não configurado'
      console.error(`vigia-leads-clara: aviso NÃO enviado — ${motivo}`)
      await supabase.from('logs_integracao').insert({
        portal: PORTAL_LOG,
        status: 'aviso_nao_enviado',
        payload_erro: { ...registro, motivo },
      })
      return json({ ok: false, erro: motivo, ...resumo }, 500)
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
      body: JSON.stringify({ from: REMETENTE, to: destinos, subject: assunto, html, text: texto }),
    })
    const respostaResend = await res.text()
    await supabase.from('logs_integracao').insert({
      portal: PORTAL_LOG,
      status: res.ok ? 'aviso_enviado' : 'aviso_nao_enviado',
      payload_erro: {
        ...registro,
        resend_status: res.status,
        resend_resposta: respostaResend.slice(0, 300),
      },
    })
    if (!res.ok) {
      console.error('vigia-leads-clara: Resend recusou o e-mail', res.status, respostaResend)
      return json({ ok: false, erro: 'resend_recusou', status: res.status }, 502)
    }
    return json({ ok: true, enviado: true, ...resumo, novos: novos.length })
  } catch (err) {
    console.error('vigia-leads-clara:', err)
    return json({ ok: false, erro: (err as Error).message }, 500)
  }
})
