import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'

// 03/12/2026 (autorizado pela Adriana, Fase B item 2 de docs/plano-limpeza-e-monitoramento.md):
// "vigia de dentro". Chamada pelo cron `saude-sistema-cron-job` a cada 15 min com
// `x-internal-secret`. Pergunta ao banco se há problema (`saude_sistema_verificar()`) e, só se
// houver, manda e-mail pelo Resend — no máximo 1 aviso por problema a cada 2 h.
//
// Canal escolhido por ela em 03/12: e-mail (WhatsApp não tem modelo aprovado para alerta, e texto
// livre fora da janela de 24 h é recusado pela Meta). Destino no secret `ALERTA_EMAILS`
// (separados por vírgula) — fora do código porque o repositório é público.
//
// `{ "ensaio": true }` mostra o que seria enviado e NÃO envia nem grava nada.
// Este vigia não avisa quando o banco cai (ele cai junto): isso é o vigia do GitHub
// (`.github/workflows/vigia-saude.yml`).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const PORTAL_LOG = 'saude_sistema'
const INTERVALO_REPETICAO_MS = 2 * 60 * 60 * 1000 // 2 h
const REMETENTE = 'Carro e Cia Veículos <vendas@carroeciamotors.com.br>'

type Problema = { chave: string; titulo: string; detalhe: string }

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function escaparHtml(texto: string) {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function montarEmail(problemas: Problema[], medidas: Record<string, unknown>) {
  const quando = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date())
  const assunto =
    problemas.length === 1
      ? `[Alerta do sistema] ${problemas[0].titulo}`
      : `[Alerta do sistema] ${problemas.length} problemas no sistema`
  const itens = problemas
    .map(
      (p) =>
        `<li style="margin-bottom:12px"><strong>${escaparHtml(p.titulo)}</strong><br>${escaparHtml(p.detalhe)}</li>`,
    )
    .join('')
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
    <div style="background:#C0392B;padding:16px;text-align:center"><h2 style="color:#fff;margin:0">Alerta do sistema — Carro e Cia</h2></div>
    <div style="padding:24px;background:#f9f9f9">
      <p>Verificação de ${escaparHtml(quando)} (horário de Brasília):</p>
      <ul style="padding-left:18px">${itens}</ul>
      <p style="color:#555;font-size:13px">Medidas agora: fila do banco ${escaparHtml(String(medidas.fila_pgnet ?? '?'))}, tamanho do banco ${escaparHtml(String(medidas.tamanho_banco ?? '?'))}.</p>
      <p style="color:#555;font-size:13px">O mesmo problema só gera novo aviso depois de 2 horas. Repasse este e-mail ao Claude Code para investigar.</p>
    </div>
    <div style="background:#1A1A1A;padding:12px;text-align:center"><p style="color:#888;font-size:12px;margin:0">Aviso automático do vigia de saúde (saude-sistema)</p></div>
  </div>`
  return { assunto, html }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const corpoReq = await req.json().catch(() => ({}))
    const ensaio = corpoReq?.ensaio === true

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: verificacao, error: erroVerif } = await supabase.rpc('saude_sistema_verificar')
    if (erroVerif) throw new Error(`Falha ao verificar o banco: ${erroVerif.message}`)

    const problemas: Problema[] = verificacao?.problemas ?? []
    const medidas = verificacao?.medidas ?? {}
    if (problemas.length === 0) return json({ ok: true, problemas: 0, medidas })

    // Repetição: o que já foi avisado nas últimas 2 h não gera e-mail de novo.
    const desde = new Date(Date.now() - INTERVALO_REPETICAO_MS).toISOString()
    const { data: avisados, error: erroLog } = await supabase
      .from('logs_integracao')
      .select('payload_erro')
      .eq('portal', PORTAL_LOG)
      .eq('status', 'alerta_enviado')
      .gte('created_at', desde)
    if (erroLog) throw new Error(`Falha ao ler avisos anteriores: ${erroLog.message}`)
    const jaAvisadas = new Set((avisados ?? []).map((l: any) => l.payload_erro?.chave))
    const novos = problemas.filter((p) => !jaAvisadas.has(p.chave))

    if (novos.length === 0) {
      return json({
        ok: true,
        problemas: problemas.length,
        novos: 0,
        motivo: 'ja_avisado_ha_menos_de_2h',
      })
    }

    const { assunto, html } = montarEmail(novos, medidas)
    const destinos = (Deno.env.get('ALERTA_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean)

    if (ensaio) {
      return json({
        ok: true,
        ensaio: true,
        novos,
        assunto,
        destinos_configurados: destinos.length,
      })
    }

    const chave = Deno.env.get('RESEND_API_KEY')
    if (!chave || destinos.length === 0) {
      const motivo = !chave ? 'RESEND_API_KEY não configurada' : 'ALERTA_EMAILS não configurado'
      console.error(`saude-sistema: alerta NÃO enviado — ${motivo}`, novos)
      await supabase
        .from('logs_integracao')
        .insert(
          novos.map((p) => ({
            portal: PORTAL_LOG,
            status: 'alerta_nao_enviado',
            payload_erro: { ...p, motivo },
          })),
        )
      return json({ ok: false, erro: motivo, novos }, 500)
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
      body: JSON.stringify({ from: REMETENTE, to: destinos, subject: assunto, html }),
    })
    const respostaResend = await res.text()
    const status = res.ok ? 'alerta_enviado' : 'alerta_nao_enviado'
    await supabase.from('logs_integracao').insert(
      novos.map((p) => ({
        portal: PORTAL_LOG,
        status,
        payload_erro: {
          ...p,
          resend_status: res.status,
          resend_resposta: respostaResend.slice(0, 500),
        },
      })),
    )
    if (!res.ok) {
      console.error('saude-sistema: Resend recusou o e-mail', res.status, respostaResend)
      return json({ ok: false, erro: 'resend_recusou', status: res.status }, 502)
    }
    return json({ ok: true, enviados: novos.length })
  } catch (err) {
    console.error('saude-sistema:', err)
    return json({ ok: false, erro: (err as Error).message }, 500)
  }
})
