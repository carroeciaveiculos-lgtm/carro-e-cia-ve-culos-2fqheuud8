import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { isEquipePhone } from '../_shared/whatsapp-commands.ts'
import { primeiroNome as primeiroNomeLead } from '../_shared/abertura-portal.ts'

// 29/11/2026 (autorizado pela Adriana): quem simula financiamento no site vira lead na hora
// (origem site_simulador). Se o cliente NÃO escrever no WhatsApp em 5 minutos, a Clara manda o
// modelo aprovado `simulacao_site_clara` (a Meta só deixa iniciar conversa com modelo aprovado).
// Regras de segurança:
// - um envio por lead, no máximo (marca em marketing_logs ANTES de enviar; erro não reenvia);
// - só leads de 5 a 60 minutos atrás (lead velho nunca recebe — evita disparo em massa);
// - não manda se o cliente ou um atendente já falou, inclusive em outro lead com o mesmo número
//   escrito com/sem o 9º dígito; nem para número da equipe; nem com a Clara desligada no lead.
// Chamada pelo cron do banco a cada minuto, com x-internal-secret.
// `{ dry_run: true }` lista quem receberia e NÃO envia.

const TEMPLATE = 'simulacao_site_clara'
const LOG_TIPO = 'simulador_clara_template'
const ESPERA_MIN = 5
const JANELA_MAX_MIN = 60

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-internal-secret',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// Mesmo critério do receive-leads: 55 + DDD + número, com e sem o 9º dígito.
function variantesTelefone(bruto: string): string[] {
  let d = (bruto || '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (!d.startsWith('55') || (d.length !== 12 && d.length !== 13)) return d ? [d] : []
  if (d.length === 13 && d[4] === '9') return [`${d.slice(0, 4)}${d.slice(5)}`, d]
  if (d.length === 12 && /[6-9]/.test(d[4])) return [d, `${d.slice(0, 4)}9${d.slice(4)}`]
  return [d]
}

// Parâmetro de modelo não aceita quebra de linha, tab nem 4+ espaços seguidos.
function limpar(v: string): string {
  return v
    .replace(/[\n\r\t]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .slice(0, 60)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const { dry_run } = await req.json().catch(() => ({}))
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const agora = Date.now()
    const { data: leads, error } = await supabase
      .from('leads')
      .select('id, nome, telefone, veiculo_interesse, ai_enabled, created_at')
      .eq('origem', 'site_simulador')
      .gte('created_at', new Date(agora - JANELA_MAX_MIN * 60_000).toISOString())
      .lte('created_at', new Date(agora - ESPERA_MIN * 60_000).toISOString())
    if (error) throw error

    const resultados: Array<{ lead_id: string; acao: string }> = []

    for (const lead of leads || []) {
      const pular = (motivo: string) => resultados.push({ lead_id: lead.id, acao: motivo })

      if (!lead.telefone || isEquipePhone(lead.telefone)) {
        pular('sem_telefone_ou_equipe')
        continue
      }
      if (lead.ai_enabled === false) {
        pular('clara_desligada')
        continue
      }

      const { count: jaRegistrado } = await supabase
        .from('marketing_logs')
        .select('id', { count: 'exact', head: true })
        .eq('tipo', LOG_TIPO)
        .eq('detalhes->>lead_id', lead.id)
      if ((jaRegistrado || 0) > 0) {
        pular('ja_enviado')
        continue
      }

      // O cliente pode ter escrito e caído num lead com o número escrito do outro jeito.
      const { data: mesmos } = await supabase
        .from('leads')
        .select('id')
        .in('telefone', variantesTelefone(lead.telefone))
      const ids = (mesmos || []).map((l) => l.id)
      const { count: conversou } = await supabase
        .from('conversation_history')
        .select('id', { count: 'exact', head: true })
        .in('lead_id', ids.length ? ids : [lead.id])
        .in('sender', ['client', 'human'])
        .gte(
          'created_at',
          new Date(new Date(lead.created_at).getTime() - 30 * 60_000).toISOString(),
        )
      if ((conversou || 0) > 0) {
        pular('cliente_ja_conversou')
        continue
      }

      const primeiroNome = primeiroNomeLead(lead.nome)
      const veiculo = limpar(lead.veiculo_interesse || '') || 'veículo que você escolheu'
      const texto =
        `Olá, ${primeiroNome}! Aqui é a Clara, da Carro e Cia Veículos. Recebemos a simulação de ` +
        `financiamento que você fez no nosso site para o ${veiculo}. Para seguirmos com a análise ` +
        `das condições, é só responder esta mensagem por aqui.`

      if (dry_run) {
        pular('enviaria')
        continue
      }

      // Marca ANTES de enviar: se duas execuções se cruzarem ou o envio falhar, nunca manda 2 vezes.
      const { data: marca, error: erroMarca } = await supabase
        .from('marketing_logs')
        .insert({ tipo: LOG_TIPO, status: 'enviando', detalhes: { lead_id: lead.id } })
        .select('id')
        .single()
      if (erroMarca || !marca) {
        pular('erro_ao_marcar')
        continue
      }

      const { data: resp, error: erroEnvio } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          action: 'template',
          to: lead.telefone,
          templateName: TEMPLATE,
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: primeiroNome },
                { type: 'text', text: veiculo },
              ],
            },
          ],
          text: texto,
          leadId: lead.id,
          origem: 'clara',
        },
      })
      const ok = !erroEnvio && !resp?.error
      if (!ok) console.error(`simulador-clara-cron: Meta recusou para o lead ${lead.id}`)
      // Só o id do lead no log — nada de nome/telefone do cliente.
      await supabase
        .from('marketing_logs')
        .update({
          status: ok ? 'aceito_meta' : 'recusado_meta',
          detalhes: {
            lead_id: lead.id,
            erro: ok ? null : String(erroEnvio?.message || resp?.error || '').slice(0, 300),
          },
        })
        .eq('id', marca.id)
      pular(ok ? 'enviado' : 'falhou')
    }

    return json({ success: true, dry_run: !!dry_run, analisados: leads?.length || 0, resultados })
  } catch (err: any) {
    console.error('simulador-clara-cron:', err)
    return json({ success: false, error: err.message }, 500)
  }
})
