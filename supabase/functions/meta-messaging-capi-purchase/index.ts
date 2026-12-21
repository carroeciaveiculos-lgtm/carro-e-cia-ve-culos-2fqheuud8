import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { registrarRespostaEvento } from '../_shared/eventos-anuncio.ts'
import { enviarEventoMensagem } from '../_shared/meta-messaging-capi.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Disparado pelo trigger de banco trigger_notify_lead_fechado (ver migration
// leads_ctwa_clid_e_trigger_purchase_capi) sempre que leads.status vira
// 'fechado'. Manda o evento Purchase pro Conversions API for Messaging —
// mesmo padrao ja usado em meta-capi-postback pro Pixel do site, mas nesse
// dataset separado (carroecia_mensagens), ligado ao WhatsApp.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  // Bloco C (16/12/2026): só o gatilho do banco, com a senha interna, pode chamar.
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const { lead_id, telefone, ctwa_clid, veiculo_interesse } = await req.json()

    if (!lead_id || !telefone) {
      return new Response(JSON.stringify({ error: 'lead_id e telefone sao obrigatorios' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Testado contra o validador real da Meta (24/08/2026): ctwa_clid e
    // OBRIGATORIO nesse dataset — sem ele a Meta rejeita o evento inteiro.
    // Leads que fecharam sem nunca ter capturado ctwa_clid (organico, ou
    // fechados antes dessa coluna existir) nao tem como mandar esse evento.
    if (!ctwa_clid) {
      return new Response(JSON.stringify({ success: false, skipped: 'sem_ctwa_clid', lead_id }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 21/12/2026 (Etapa 4 do funil): o valor vem da venda registrada, e só vai para a Meta com a
    // chave `meta_valor_venda` ligada. Antes vinha de leads.valor_veiculo, que está sempre vazio.
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )
    const [{ data: config }, { data: venda }] = await Promise.all([
      supabase.from('eventos_anuncio_config').select('meta_valor_venda').maybeSingle(),
      supabase
        .from('vendas')
        .select('valor_negociado')
        .eq('lead_id', lead_id)
        .is('cancelada_em', null)
        .order('criado_em', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])
    const valor = venda?.valor_negociado == null ? null : Number(venda.valor_negociado)

    const resultado = await enviarEventoMensagem({
      eventName: 'Purchase',
      eventId: `purchase-${lead_id}`,
      telefone,
      ctwaClid: ctwa_clid || null,
      valor: config?.meta_valor_venda ? valor : null,
    })
    await registrarRespostaEvento(supabase, {
      leadId: lead_id,
      plataforma: 'meta',
      evento: 'venda',
      valor,
      resposta: resultado,
    })

    return new Response(
      JSON.stringify({ success: resultado.ok, veiculo_interesse, capi_response: resultado.body }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err: any) {
    console.error('Erro em meta-messaging-capi-purchase:', err.message)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
