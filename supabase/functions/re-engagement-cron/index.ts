import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { isEquipePhone } from '../_shared/whatsapp-commands.ts'
import { primeiroNome } from '../_shared/abertura-portal.ts'
import { buscarLeadsSemWhatsapp } from '../_shared/numero-sem-whatsapp.ts'

// Leads que nunca recebem o reengajamento automático (07/12/2026):
// - skalo_import: leads importados do Skalo;
// - importacao_planilha: leads do botão "Importar" da tela Leads (17/12/2026);
// - napista, webmotors, olx, mercadolivre: leads de portal. O modelo `reengajamento_frio` seria
//   a PRIMEIRA mensagem da loja para quem só preencheu o portal (o texto é para quem já conversou).
//   A equipe faz o 1º contato até existir a boas-vindas de portal (Fase 2,
//   docs/plano-paridade-skalo.md). Decisão da Adriana em 07/12/2026 (opção A).
// `.or` com `source.is.null`: `not.in` sozinho também descartaria os leads com source vazio.
const FILTRO_SOURCE_SEM_REENGAJAMENTO =
  'source.is.null,source.not.in.(skalo_import,importacao_planilha,napista,webmotors,olx,mercadolivre)'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

// 16/12/2026: chave geral "Parar IA / Liberar IA" (tabela clara_controle, uma linha). Se a
// leitura falhar, a Clara segue ATIVA (regra da loja: nenhum lead sem atendimento da Clara).
// deno-lint-ignore no-explicit-any
async function claraPausadaGlobal(supabase: any): Promise<boolean> {
  const { data, error } = await supabase
    .from('clara_controle')
    .select('ativa')
    .eq('id', 1)
    .maybeSingle()
  if (error) {
    console.error('clara_controle: leitura falhou, seguindo com a Clara ativa:', error.message)
    return false
  }
  return data?.ativa === false
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // Chave geral parada: sem follow-up da Clara.
    if (await claraPausadaGlobal(supabase)) {
      return new Response(JSON.stringify({ success: true, skipped: 'clara_pausada_global' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Reativado em 21/09/2026: o achado de 24/08 (template nunca existiu de
    // verdade na conta aprovada) foi confirmado de novo — os 3 nomes
    // mencionados no comentário antigo (reengajamento_frio/quente/
    // pos_visita) nunca chegaram a ser submetidos de fato, apesar do
    // comentário dizer "PENDING". Submetido agora pra valer:
    // 'reengajamento_frio' (categoria Marketing, ainda PENDING no momento
    // desse deploy — Marketing demora mais que Utility pra revisar). O cron
    // já pode rodar; até a Meta aprovar, o envio falha em silêncio e cai no
    // catch/log abaixo, sem quebrar nada.
    const REENGAJAMENTO_PAUSADO = false
    if (REENGAJAMENTO_PAUSADO) {
      return new Response(
        JSON.stringify({
          success: true,
          paused: true,
          motivo:
            "Reengajamento pausado — template 'reengajamento_frio' não existe na conta aprovada da Meta. Ver comentário no código.",
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
      )
    }

    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    // Busca leads frios inativos de forma controlada (limitado a 30 por execução para evitar timeouts)
    const { data: leadsFrios, error: errorFrios } = await supabase
      .from('leads')
      .select('id, telefone, nome, status, temperatura')
      .eq('temperatura', 'frio')
      .neq('status', 'perdido')
      .neq('status', 'fechado')
      // Importados do Skalo e leads de portal ficam de fora (ver FILTRO_SOURCE_SEM_REENGAJAMENTO).
      .or(FILTRO_SOURCE_SEM_REENGAJAMENTO)
      .lt('updated_at', sevenDaysAgo.toISOString())
      .limit(30) // Garantia de estabilidade e prevenção contra quedas de execução

    if (errorFrios) throw errorFrios

    // Item F (24/08/2026, pedido da Adriana): lead frio espera 7 dias pra
    // reengajar, mas um lead que já esquentou (morno/quente) e foi pro
    // silêncio merece retorno bem mais rápido — 48h — porque ele já
    // demonstrou interesse real; silêncio nessa faixa é sinal de abandono
    // no meio do processo, não só "ainda não decidiu". Reusa o MESMO
    // template já aprovado (reengajamento_frio) pra não depender de um novo
    // ciclo de aprovação da Meta — o texto do template não foi revisado pra
    // esse caso específico, então se soar frio demais pra um lead quente,
    // vale considerar pedir um template novo mais pra frente. Exclui
    // agendamento/visita porque esses leads já têm um próximo passo marcado
    // — reengajar de novo seria confuso.
    const twoDaysAgo = new Date()
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2)

    const { data: leadsMornoQuente, error: errorMornoQuente } = await supabase
      .from('leads')
      .select('id, telefone, nome, status, temperatura')
      .in('temperatura', ['morno', 'quente'])
      .not('status', 'in', '(perdido,fechado,agendamento,visita)')
      .or(FILTRO_SOURCE_SEM_REENGAJAMENTO)
      .lt('updated_at', twoDaysAgo.toISOString())
      .limit(20)

    if (errorMornoQuente) throw errorMornoQuente

    const leadsCandidatos = [...(leadsFrios || []), ...(leadsMornoQuente || [])]

    // Limite de reengajamentos por lead (12/08/2026, pedido da Adriana): sem
    // isso, um lead que nunca esquenta recebe o mesmo template a cada 7 dias
    // pra sempre. Mandar template pra quem não responde repetidamente piora a
    // "quality rating" do número no WhatsApp Business (métrica da Meta que
    // pode restringir o número de enviar mais mensagens) — por isso o limite,
    // não é só spam pro cliente. Contado via conversation_history (sem
    // migration nova): cada envio anterior já grava o marcador abaixo.
    const MAX_REENGAJAMENTOS_FRIO = 3
    // Item F: cap mais baixo pra morno/quente — se um lead que já esquentou
    // não responde a 2 tentativas, o caminho certo é virar tarefa humana
    // (ver item de encaminhamento humano), não continuar insistindo por
    // automação.
    const MAX_REENGAJAMENTOS_QUENTE = 2
    const MARCADOR_REENGAJAMENTO = '[Template Automático de Reengajamento Enviado]'
    const maxReengajamentosPara = (l: { temperatura: string }) =>
      l.temperatura === 'frio' ? MAX_REENGAJAMENTOS_FRIO : MAX_REENGAJAMENTOS_QUENTE

    const idsCandidatos = leadsCandidatos.map((l) => l.id)
    let leads = leadsCandidatos
    if (idsCandidatos.length > 0) {
      const { data: historico } = await supabase
        .from('conversation_history')
        .select('lead_id')
        .in('lead_id', idsCandidatos)
        .eq('message_text', MARCADOR_REENGAJAMENTO)

      const contagemPorLead = new Map<string, number>()
      for (const h of historico || []) {
        contagemPorLead.set(h.lead_id, (contagemPorLead.get(h.lead_id) || 0) + 1)
      }

      const noLimite = leadsCandidatos.filter(
        (l) => (contagemPorLead.get(l.id) || 0) >= maxReengajamentosPara(l),
      )
      if (noLimite.length > 0) {
        console.log(
          `${noLimite.length} lead(s) já atingiram o limite de reengajamentos, pulando: ${noLimite.map((l) => l.id).join(', ')}`,
        )
      }
      leads = leadsCandidatos.filter(
        (l) => (contagemPorLead.get(l.id) || 0) < maxReengajamentosPara(l),
      )
    }

    console.log(`Iniciando envio de lote de reengajamento para ${leads?.length || 0} leads...`)

    let sentCount = 0

    // 10/12/2026: não insiste em número que a Meta já recusou com 131026 (sem WhatsApp).
    const semWhatsapp = await buscarLeadsSemWhatsapp(
      supabase,
      (leads || []).map((l) => l.id),
    )

    for (const lead of leads || []) {
      if (semWhatsapp.has(lead.id)) {
        console.log(
          `Lead ${lead.id}: número sem WhatsApp (erro 131026 anterior), reengajamento pulado`,
        )
        continue
      }
      // Achado 29/10/2026 (PR #1, trazido em 24/11/2026): o número da Adriana
      // caiu como lead e recebeu o template de reengajamento em 27/10. Número
      // interno (Adriana/Fernando, lista de whatsapp-commands.ts) nunca entra.
      if (lead.telefone && isEquipePhone(lead.telefone)) {
        console.log(`Lead ${lead.id} tem telefone interno, reengajamento pulado`)
        continue
      }
      if (lead.telefone) {
        try {
          const waToken =
            Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')!
          const waPhoneId =
            Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')!

          // 24/11/2026: telefone gravado sem o 55 (ex.: "34999990000") fazia a
          // Meta recusar o envio com erro 131026 (caso real de 23/11). Número
          // brasileiro com DDD tem 10 (fixo) ou 11 (celular) dígitos — nesse
          // caso acrescenta o código do país. Corrigido só aqui, não em
          // _shared/lead-dedup.ts, pra não mudar a deduplicação de leads.
          const soDigitos = lead.telefone.replace(/\D/g, '')
          const cleanPhone =
            soDigitos.length === 10 || soDigitos.length === 11 ? `55${soDigitos}` : soDigitos

          const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: cleanPhone,
              type: 'template',
              template: {
                name: 'reengajamento_frio',
                language: { code: 'pt_BR' },
                components: [
                  { type: 'body', parameters: [{ type: 'text', text: primeiroNome(lead.nome) }] },
                ],
              },
            }),
          })

          const errorData = await res.json()
          if (!res.ok) {
            throw new Error(`Meta API Error: ${JSON.stringify(errorData)}`)
          }

          // Grava no histórico do CRM o disparo do template. "Aceito pela Meta" não é "entregue":
          // guarda o wamid para o webhook marcar depois entregue/lido/falhou (ex.: erro 131042,
          // pagamento pendente). Sem as colunas novas, cai para o insert simples.
          const wamid: string | null = errorData?.messages?.[0]?.id ?? null
          const linhaHistorico = {
            lead_id: lead.id,
            sender: 'bot',
            message_text: MARCADOR_REENGAJAMENTO,
          }
          const { error: histError } = await supabase.from('conversation_history').insert(
            wamid
              ? {
                  ...linhaHistorico,
                  wamid,
                  status_envio: 'enviado',
                  status_em: new Date().toISOString(),
                }
              : linhaHistorico,
          )
          if (histError && wamid) {
            await supabase.from('conversation_history').insert(linhaHistorico)
          }

          // Atualiza o updated_at imediatamente para garantir que ele não caia no filtro de reengajamento novamente
          await supabase
            .from('leads')
            .update({ updated_at: new Date().toISOString() })
            .eq('id', lead.id)

          sentCount++
          console.log(`Template enviado com sucesso para o lead: ${lead.nome} (${cleanPhone})`)
        } catch (err: any) {
          console.error(`Erro ao processar reengajamento do lead ${lead.id}:`, err.message)

          await supabase.from('logs_integracao').insert({
            portal: 'whatsapp_reengagement',
            status: 'error',
            payload_erro: { error: err.message, lead_id: lead.id },
          })
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, processed: leads?.length, sent: sentCount }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (err: any) {
    console.error('Erro geral na função re-engagement-cron:', err.message)
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
