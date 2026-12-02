import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { confirmarMapeamentoNapista } from '../_shared/napista-mapeamento.ts'

// Recebe a escolha do humano na tela de revisão e aplica o mapeamento
// confirmado. Espera: { veiculo_id, napista_modelo_id?, napista_version_id? }
// — vêm dos botões de candidato que o front mostra. Espelha
// wm-confirmar-mapeamento, com duas diferenças:
// 1) checa pendência tanto em napista_mapeamento_veiculos quanto em
//    wm_mapeamento_veiculos antes de liberar requires_review (o WM só olha
//    a própria tabela — se um veículo tiver pendência nas duas plataformas
//    ao mesmo tempo, confirmar só a do WM lá liberaria o flag cedo demais).
// 2) Achado testando ao vivo (14/08/2026): quando a pendência é de
//    modelo/versão, cor/câmbio/combustível NUNCA foram checados (o
//    napista-mapear-veiculo para antes de chegar lá) — sem refazer esse
//    passo aqui, o veículo virava "mapeado" com os 3 campos vazios,
//    pronto pra "publicar" sem dado nenhum de cor/câmbio/combustível.
// Porta do painel (verify_jwt = true); o miolo está em
// _shared/napista-mapeamento.ts desde 01/12/2026, compartilhado com a nina-estoque.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    const { veiculo_id, napista_modelo_id, napista_version_id } = await req.json()
    const corpo = await confirmarMapeamentoNapista(supabase, {
      veiculo_id,
      napista_modelo_id,
      napista_version_id,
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
