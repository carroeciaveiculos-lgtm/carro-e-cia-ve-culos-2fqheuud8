import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { consultarPlaca } from '../_shared/consulta-placa.ts'
import { isFuncionarioAtivoOuInterno } from '../_shared/funcionario-auth.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

// Porta do painel (verify_jwt = true). O miolo (cache, ApiBrasil, simulação sem
// token, corte Modelo/Versão e gravação no cache) está em
// _shared/consulta-placa.ts desde 01/12/2026, compartilhado com a nina-estoque.
// O painel mantém `permitirSimulacao: true` (comportamento de antes).
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // verify_jwt aceita a chave pública do site; aqui só passa quem é da equipe (22/12/2026).
  if (!(await isFuncionarioAtivoOuInterno(req))) {
    return new Response(JSON.stringify({ success: false, error: 'Não autorizado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const { placa } = await req.json()

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseKey)

    const { data, cached } = await consultarPlaca(supabase, placa, { permitirSimulacao: true })

    // Mesma resposta de antes: `cached: true` só no acerto de cache.
    const corpo = cached ? { success: true, data, cached: true } : { success: true, data }
    return new Response(JSON.stringify(corpo), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
