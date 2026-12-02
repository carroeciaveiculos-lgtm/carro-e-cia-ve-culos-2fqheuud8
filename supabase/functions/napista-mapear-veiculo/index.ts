import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { mapearVeiculoNapista } from '../_shared/napista-mapeamento.ts'

// Produção desde 18/08/2026 — ver docs/integracao-napista.md.
// Porta do painel (verify_jwt = true). O mapeamento em si (marca, modelo,
// versão, cor/câmbio/combustível, download do catálogo da marca) está em
// _shared/napista-mapeamento.ts desde 01/12/2026, compartilhado com a
// nina-estoque.

function responder(body: Record<string, any>) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    const { veiculo_id, force, sincronizar_catalogo } = await req.json()
    return responder(
      await mapearVeiculoNapista(supabase, { veiculo_id, force, sincronizar_catalogo }),
    )
  } catch (err: any) {
    return responder({ success: false, error: err.message })
  }
})
