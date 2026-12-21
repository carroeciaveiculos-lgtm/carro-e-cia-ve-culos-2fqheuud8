import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  // Bloco C (16/12/2026): só o gatilho do banco, com a senha interna, pode chamar.
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const { vehicle_id, marca, modelo, status } = await req.json()

    if (!vehicle_id || status !== 'vendido') {
      return new Response(
        JSON.stringify({ error: 'Invalid payload - vehicle_id and status=Vendido required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // 21/12/2026 (Etapa 4 do funil): saiu daqui o evento Purchase para o pixel do site. Ele ia sem
    // nenhum identificador do cliente, o que a Meta não aceita, e a função respondia "sucesso" mesmo
    // assim. A venda é avisada à Meta por meta-messaging-capi-purchase, com o clique do anúncio.
    // Fica só o pedido para pausar o anúncio do carro vendido, igual a antes.
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    if (supabaseUrl) {
      try {
        await fetch(`${supabaseUrl}/functions/v1/ads-agent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'pause_sold_ads',
            platform: 'meta',
            params: { vehicle_id, marca, modelo },
          }),
        })
      } catch (e) {
        console.error('Failed to trigger ad pausing:', e)
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    console.error('meta-capi-postback:', err)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
