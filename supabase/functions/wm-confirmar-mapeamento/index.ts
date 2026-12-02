import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { confirmarMapeamentoWebmotors } from '../_shared/wm-mapeamento.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

// Recebe a escolha do humano na tela de pendências e aplica o mapeamento confirmado.
// Espera: { veiculo_id, codigo_modelo_wm, codigo_versao_wm } - os dois últimos
// vêm dos botões de candidato que o front mostra (ou de busca manual, se nenhum bateu).
// Porta do painel (verify_jwt = true); o miolo está em _shared/wm-mapeamento.ts
// desde 01/12/2026, compartilhado com a nina-estoque.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    const { veiculo_id, codigo_modelo_wm, codigo_versao_wm, forcar } = await req.json()
    const corpo = await confirmarMapeamentoWebmotors(supabase, {
      veiculo_id,
      codigo_modelo_wm,
      codigo_versao_wm,
      forcar,
    })
    return new Response(JSON.stringify(corpo), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
