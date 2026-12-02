import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { mapearVeiculoWebmotors } from '../_shared/wm-mapeamento.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

// Porta do painel (verify_jwt = true). O mapeamento em si (marca, modelo,
// versão, lugares, cor/câmbio/combustível) está em _shared/wm-mapeamento.ts
// desde 01/12/2026, compartilhado com a nina-estoque.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    const { veiculo_id, force } = await req.json()
    return responder(await mapearVeiculoWebmotors(supabase, veiculo_id, force))
  } catch (err: any) {
    return responder({ success: false, error: err.message })
  }
})

function responder(body: Record<string, any>) {
  return new Response(JSON.stringify(body), {
    headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
  })
}
