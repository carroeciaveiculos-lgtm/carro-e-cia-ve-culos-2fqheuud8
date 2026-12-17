import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { recalcularAiScore } from '../_shared/lead-score.ts'

// Recalculo diário da nota dos leads (08/12/2026, paridade com o Skalo: a nota cai sozinha com o
// tempo). Sem isto, a nota só mudava quando o cliente mandava mensagem.
//
// Regras de segurança:
// - só leads em andamento (fora de fechado/perdido) criados nos últimos 60 dias;
// - PULA os importados do Skalo (source = 'skalo_import'): eles têm a temperatura que veio de lá, e
//   rebaixar tudo de uma vez seria perder informação. Quando o cliente volta a conversar, o
//   recálculo por mensagem (ai-sdr) assume;
// - não mexe na etapa do Kanban, só em ai_score, score_detalhe e temperatura.
//
// Chamada pelo cron do banco com `x-internal-secret`. `{ "dry_run": true }` só conta.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-internal-secret',
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const JANELA_DIAS = 60
const LIMITE = 1000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const corpo = await req.json().catch(() => ({}))
  const dryRun = corpo?.dry_run === true

  const desde = new Date(Date.now() - JANELA_DIAS * 86_400_000).toISOString()
  const { data: leads, error } = await supabase
    .from('leads')
    .select('id')
    .not('status', 'in', '(fechado,perdido)')
    .or('source.is.null,source.not.in.(skalo_import,importacao_planilha)')
    .gte('created_at', desde)
    .limit(LIMITE)
  if (error) return json({ error: error.message }, 500)

  const ids = (leads ?? []).map((l: { id: string }) => l.id)
  if (dryRun) return json({ ok: true, dry_run: true, leads: ids.length })

  let atualizados = 0
  let erros = 0
  // Em lotes de 5 para não sobrecarregar o banco.
  for (let i = 0; i < ids.length; i += 5) {
    const lote = ids.slice(i, i + 5)
    const rs = await Promise.allSettled(lote.map((id: string) => recalcularAiScore(supabase, id)))
    for (const r of rs) {
      if (r.status === 'fulfilled') atualizados++
      else {
        erros++
        console.error('[score-leads-cron] falha:', r.reason)
      }
    }
  }

  return json({ ok: true, leads: ids.length, atualizados, erros })
})
