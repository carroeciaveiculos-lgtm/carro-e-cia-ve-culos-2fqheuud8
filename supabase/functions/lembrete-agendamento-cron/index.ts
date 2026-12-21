import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { deveLembrarAgora, fimDoDia } from './regras.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

// Bloco 4 do fluxo de agendamentos (13/08/2026, pedido da Adriana). Roda de hora em hora (cron).
// Desde 21/12/2026 o cliente recebe às 7h do dia da visita (ver regras.ts); quem marca no próprio
// dia, depois das 7h, recebe de 1 a 3 h antes. Usa template aprovado pela Meta porque pode já ter
// passado mais de 24h desde a última mensagem do cliente — texto livre falharia nesse caso.
//
// `confirmacao_visita_dia` pergunta se o cliente confirma a presença. Enquanto a Meta não aprovar,
// segue o `lembrete_agendamento`; a troca é automática pelo status em whatsapp_templates. Os dois
// têm as mesmas variáveis: {{1}} nome, {{2}} horário.
const TEMPLATE_CONFIRMACAO = 'confirmacao_visita_dia'
const TEMPLATE_LEMBRETE = 'lembrete_agendamento'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const waToken = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')!
    const waPhoneId =
      Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')!

    const agora = new Date()
    const { data: abertosHoje, error } = await supabase
      .from('agendamentos_visita')
      .select('id, data_hora, created_at, lead_id, leads(nome, telefone)')
      .eq('status', 'agendado')
      .is('lembrete_enviado_em', null)
      .gte('data_hora', agora.toISOString())
      .lt('data_hora', fimDoDia(agora).toISOString())

    if (error) throw error

    const agendamentos = (abertosHoje || []).filter((ag) =>
      deveLembrarAgora(agora, new Date(ag.data_hora), new Date(ag.created_at)),
    )

    const { data: aprovado } = await supabase
      .from('whatsapp_templates')
      .select('nome')
      .eq('nome', TEMPLATE_CONFIRMACAO)
      .eq('status', 'APPROVED')
      .limit(1)
      .maybeSingle()
    const template = aprovado ? TEMPLATE_CONFIRMACAO : TEMPLATE_LEMBRETE

    let enviados = 0
    for (const ag of agendamentos) {
      const lead = (ag as any).leads
      if (!lead?.telefone) continue

      const horaFormatada = new Date(ag.data_hora).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
      })

      try {
        const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: lead.telefone.replace(/\D/g, ''),
            type: 'template',
            template: {
              name: template,
              language: { code: 'pt_BR' },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: lead.nome || 'Cliente' },
                    { type: 'text', text: horaFormatada },
                  ],
                },
              ],
            },
          }),
        })
        const responseData = await res.json()
        if (!res.ok) throw new Error(JSON.stringify(responseData))

        await supabase
          .from('agendamentos_visita')
          .update({ lembrete_enviado_em: new Date().toISOString() })
          .eq('id', ag.id)

        // 10/11/2026: o lembrete não aparecia no Conversador. Grava com o wamid para o webhook
        // marcar entregue/lido/falhou. Bloco isolado: falha aqui nunca impede o envio já feito.
        try {
          const wamid: string | null = responseData?.messages?.[0]?.id ?? null
          const linha = {
            lead_id: ag.lead_id,
            sender: 'bot',
            message_text: `[Template: ${template}] Lembrete da visita às ${horaFormatada}`,
          }
          const { error: histError } = await supabase
            .from('conversation_history')
            .insert(
              wamid
                ? { ...linha, wamid, status_envio: 'enviado', status_em: new Date().toISOString() }
                : linha,
            )
          if (histError && wamid) await supabase.from('conversation_history').insert(linha)
        } catch (histErr) {
          console.error('Falha ao gravar lembrete no histórico:', histErr)
        }
        enviados++
      } catch (err: any) {
        console.error(`Erro ao enviar lembrete do agendamento ${ag.id}:`, err.message)
        await supabase.from('logs_integracao').insert({
          portal: 'whatsapp_lembrete_agendamento',
          status: 'error',
          payload_erro: { error: err.message, agendamento_id: ag.id },
        })
      }
    }

    return new Response(
      JSON.stringify({ success: true, candidatos: agendamentos.length, enviados }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err: any) {
    console.error('Erro geral em lembrete-agendamento-cron:', err.message)
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
