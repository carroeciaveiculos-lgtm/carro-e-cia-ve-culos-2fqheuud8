import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { montarAviso } from './mensagem.ts'
import { acharPares, type Ficha } from './regras.ts'

// 22/12/2026 (pedido da Dryka): avisa a equipe quando surge um par forte em Compra e Venda, no sino
// do painel e no WhatsApp da equipe de vendas. Nunca fala com o cliente.
// Chamada pela regra do banco em `compra_venda_fichas`, com `x-internal-secret`.
// `{ ficha_id, dry_run: true }` monta a mensagem e não grava nem envia nada.

const TEMPLATE = 'aviso_par_compra_venda'
const DESTINO = '5534997150409' // aparelho da equipe de vendas
const LOG_TIPO = 'aviso_par_compra_venda'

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
    const { ficha_id, dry_run } = await req.json()
    if (!ficha_id) return json({ success: false, error: 'ficha_id obrigatório' }, 400)

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: linhas, error } = await supabase
      .from('compra_venda_fichas')
      .select(
        'id, lado, marca, modelo, ano, valor, comissao_pct, autorizado, valida_ate, lead_id, leads(usuarios!leads_responsavel_id_fkey(nome))',
      )
      .eq('situacao', 'ativa')
      .eq('autorizado', true)
    if (error) throw error

    const fichas = (linhas ?? []).map((l: any) => ({
      ...l,
      responsavel_nome: l.leads?.usuarios?.nome ?? null,
    })) as Ficha[]
    let pares = acharPares(fichas).filter(
      (p) => p.forte && (p.comprador.id === ficha_id || p.vendedor.id === ficha_id),
    )
    if (pares.length === 0) return json({ success: true, skipped: 'sem_par_forte' })

    // Par em que a equipe já mexeu não precisa de aviso.
    const { data: mexidos, error: erroMexidos } = await supabase
      .from('compra_venda_andamentos')
      .select('comprador_id, vendedor_id')
      .or(`comprador_id.eq.${ficha_id},vendedor_id.eq.${ficha_id}`)
    if (erroMexidos) throw erroMexidos
    const chaves = new Set((mexidos ?? []).map((m) => `${m.comprador_id}:${m.vendedor_id}`))
    pares = pares.filter((p) => !chaves.has(`${p.comprador.id}:${p.vendedor.id}`))

    if (dry_run) {
      return json({
        success: true,
        dry_run: true,
        pares: pares.length,
        ...(pares.length && montarAviso(pares)),
      })
    }

    // Reserva os pares antes de avisar: cada par avisa uma vez só, mesmo com duas chamadas juntas.
    if (pares.length > 0) {
      const { data: novos, error: erroReserva } = await supabase
        .from('compra_venda_avisos')
        .upsert(
          pares.map((p) => ({ comprador_id: p.comprador.id, vendedor_id: p.vendedor.id })),
          { onConflict: 'comprador_id,vendedor_id', ignoreDuplicates: true },
        )
        .select('comprador_id, vendedor_id')
      if (erroReserva) throw erroReserva
      const reservados = new Set((novos ?? []).map((n) => `${n.comprador_id}:${n.vendedor_id}`))
      pares = pares.filter((p) => reservados.has(`${p.comprador.id}:${p.vendedor.id}`))
    }
    if (pares.length === 0) return json({ success: true, skipped: 'ja_avisado' })

    const { parametros, sino } = montarAviso(pares)

    // usuario_id nulo = toda a equipe logada vê.
    const { error: erroSino } = await supabase.from('notificacoes').insert({
      usuario_id: null,
      tipo: 'par_compra_venda',
      titulo: '🔁 Par forte em Compra e Venda',
      mensagem: sino,
    })
    if (erroSino) console.error('Falha ao gravar no sino:', erroSino.message)

    const whatsapp = await avisarWhatsApp(supabase, parametros)
    await supabase.from('marketing_logs').insert({
      tipo: LOG_TIPO,
      status: whatsapp.status,
      detalhes: { ficha_id, pares: pares.length, sino: !erroSino, ...whatsapp.detalhes },
    })
    return json({ success: !erroSino, pares: pares.length, whatsapp: whatsapp.status })
  } catch (err: any) {
    console.error('aviso-par-compra-venda:', err)
    return json({ success: false, error: err.message }, 500)
  }
})

/** Falha no WhatsApp não derruba o aviso: o sino já foi gravado. */
async function avisarWhatsApp(supabase: any, parametros: string[]) {
  // Enquanto a Meta não aprova o modelo, só o sino. Depois liga sozinho (sync-whatsapp-templates).
  const { data: modelo } = await supabase
    .from('whatsapp_templates')
    .select('status')
    .eq('nome', TEMPLATE)
    .maybeSingle()
  if (modelo?.status !== 'APPROVED') return { status: 'aguardando_modelo', detalhes: {} }

  try {
    const token = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')
    const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')
    if (!token || !phoneId) throw new Error('Credenciais do WhatsApp ausentes')
    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: DESTINO,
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
    const corpo = await res.text()
    return {
      status: res.ok ? 'aceito_meta' : 'recusado_meta',
      detalhes: { http: res.status, resposta: res.ok ? null : corpo.slice(0, 500) },
    }
  } catch (err: any) {
    return { status: 'erro_envio', detalhes: { erro: String(err.message).slice(0, 300) } }
  }
}
