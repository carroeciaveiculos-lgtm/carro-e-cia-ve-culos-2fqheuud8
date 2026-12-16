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
// 16/12/2026 (autorizado pela Dryka, "autorizo 6"): rodada manual única para alcançar os leads de
// formulário que chegaram antes da aprovação do modelo: `{ repescagem_formularios: true }` usa
// janela de 24 h e só o fluxo dos formulários. As travas são as mesmas (um envio por lead, não
// manda para quem já conversou). O cron de cada minuto continua com 60 min.

const ESPERA_MIN = 5
const JANELA_MAX_MIN = 60

// 15/12/2026 (decisão da Dryka: "modelo novo para o site"): os outros formulários do site
// (home, /contato, consignação e as LPs) também gravam lead, mas a Clara tentava abrir a conversa
// com texto livre, que a Meta recusa quando o cliente nunca escreveu. Agora seguem a mesma regra
// do simulador, com o modelo `site_contato_adriana`. Esse fluxo só envia quando o modelo estiver
// APROVADO na tabela whatsapp_templates; antes disso ele só aparece como `modelo_nao_aprovado`.
type Fluxo = {
  nome: string
  template: string
  /** Versão nova do modelo (ex.: com "Adriana"): usada assim que estiver APROVADA; até lá vale `template`. */
  templatePreferido?: string
  logTipo: string
  /** Filtro de origem em sintaxe PostgREST `or`. */
  origens: string
  exigeAprovado: boolean
}
const FLUXOS: Fluxo[] = [
  {
    nome: 'simulador',
    template: 'simulacao_site_clara',
    // 15/12/2026 (Dryka): a abertura passa a se apresentar como Adriana.
    templatePreferido: 'simulacao_site_adriana',
    logTipo: 'simulador_clara_template',
    origens: 'origem.eq.site_simulador',
    exigeAprovado: false,
  },
  {
    nome: 'formulario_site',
    template: 'site_contato_adriana',
    logTipo: 'site_formulario_clara_template',
    origens:
      'origem.eq.site_formulario,origem.eq.site_consignacao,origem.like.LP*,origem.like.Site*',
    exigeAprovado: true,
  },
]
const TIPOS_VENDEDOR = ['consignacao', 'vendedor', 'venda']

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

// O que o cliente pediu no formulário, para o {{2}} do modelo ("…pelo nosso site sobre {{2}}").
function assuntoDoFormulario(lead: {
  tipo?: string | null
  origem?: string | null
  veiculo_interesse?: string | null
  observacoes?: string | null
}): string {
  const origem = String(lead.origem || '')
  if (
    TIPOS_VENDEDOR.includes(String(lead.tipo || '')) ||
    origem === 'site_consignacao' ||
    origem.startsWith('LP') ||
    origem.startsWith('Site')
  )
    return 'a venda do seu carro'
  const interesse = /^Interesse:\s*(.+)$/m.exec(lead.observacoes || '')?.[1]
  const assunto = limpar(lead.veiculo_interesse || interesse || '')
  return assunto || 'o carro que você procura'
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
    const { dry_run, repescagem_formularios } = await req.json().catch(() => ({}))
    const janelaMaxMin = repescagem_formularios === true ? 24 * 60 : JANELA_MAX_MIN
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // Chave geral parada: a Clara não manda a saudação do formulário.
    if (await claraPausadaGlobal(supabase)) {
      return json({ success: true, skipped: 'clara_pausada_global' })
    }

    const agora = Date.now()
    const resultados: Array<{ lead_id: string; fluxo: string; acao: string }> = []
    let analisados = 0

    for (const fluxo of FLUXOS) {
      if (repescagem_formularios === true && fluxo.nome !== 'formulario_site') continue
      let modelo = fluxo.template
      if (fluxo.templatePreferido) {
        const { data: novo } = await supabase
          .from('whatsapp_templates')
          .select('status')
          .eq('nome', fluxo.templatePreferido)
          .maybeSingle()
        if (novo?.status === 'APPROVED') modelo = fluxo.templatePreferido
      }
      const nomeApresentacao = modelo.endsWith('_adriana') ? 'Adriana' : 'Clara'

      let aprovado = true
      if (fluxo.exigeAprovado) {
        const { data: tpl } = await supabase
          .from('whatsapp_templates')
          .select('status')
          .eq('nome', fluxo.template)
          .maybeSingle()
        aprovado = tpl?.status === 'APPROVED'
      }

      const { data: leads, error } = await supabase
        .from('leads')
        .select(
          'id, nome, telefone, veiculo_interesse, observacoes, tipo, origem, ai_enabled, created_at',
        )
        .or(fluxo.origens)
        .gte('created_at', new Date(agora - janelaMaxMin * 60_000).toISOString())
        .lte('created_at', new Date(agora - ESPERA_MIN * 60_000).toISOString())
      if (error) throw error
      analisados += leads?.length || 0

      for (const lead of leads || []) {
        const pular = (motivo: string) =>
          resultados.push({ lead_id: lead.id, fluxo: fluxo.nome, acao: motivo })

        // 16/12/2026: telefone de formulário vem sem o 55; normaliza antes de comparar com os
        // números da equipe (antes o celular pessoal da Adriana passava pela trava).
        const telNormalizado = variantesTelefone(lead.telefone || '').at(-1) || ''
        if (!lead.telefone || isEquipePhone(telNormalizado)) {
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
          .eq('tipo', fluxo.logTipo)
          .eq('detalhes->>lead_id', lead.id)
        if ((jaRegistrado || 0) > 0) {
          pular('ja_enviado')
          continue
        }

        // O cliente pode ter escrito e caído num lead com o número escrito do outro jeito.
        // Também conta mensagem da Clara que CHEGOU (ex.: cliente já estava na janela de 24 h).
        const { data: mesmos } = await supabase
          .from('leads')
          .select('id')
          .in('telefone', variantesTelefone(lead.telefone))
        const ids = (mesmos || []).map((l) => l.id)
        const desde = new Date(new Date(lead.created_at).getTime() - 30 * 60_000).toISOString()
        const alvo = ids.length ? ids : [lead.id]
        const [{ count: conversou }, { count: claraChegou }] = await Promise.all([
          supabase
            .from('conversation_history')
            .select('id', { count: 'exact', head: true })
            .in('lead_id', alvo)
            .in('sender', ['client', 'human'])
            .gte('created_at', desde),
          supabase
            .from('conversation_history')
            .select('id', { count: 'exact', head: true })
            .in('lead_id', alvo)
            .eq('sender', 'bot')
            .in('status_envio', ['enviado', 'entregue', 'lido'])
            .gte('created_at', desde),
        ])
        if ((conversou || 0) > 0 || (claraChegou || 0) > 0) {
          pular('cliente_ja_conversou')
          continue
        }

        if (!aprovado) {
          pular('modelo_nao_aprovado')
          continue
        }

        const primeiroNome = primeiroNomeLead(lead.nome)
        let segundo: string
        let texto: string
        if (fluxo.nome === 'simulador') {
          segundo = limpar(lead.veiculo_interesse || '') || 'veículo que você escolheu'
          texto =
            `Olá, ${primeiroNome}! Aqui é a ${nomeApresentacao}, da Carro e Cia Veículos. Recebemos a simulação de ` +
            `financiamento que você fez no nosso site para o ${segundo}. Para seguirmos com a análise ` +
            `das condições, é só responder esta mensagem por aqui.`
        } else {
          segundo = assuntoDoFormulario(lead)
          texto =
            `Olá, ${primeiroNome}! Aqui é a Adriana, da Carro e Cia Veículos. Recebemos seu contato ` +
            `pelo nosso site sobre ${segundo}. Para seguirmos, é só responder esta mensagem por aqui.`
        }

        if (dry_run) {
          pular('enviaria')
          continue
        }

        // Marca ANTES de enviar: se duas execuções se cruzarem ou o envio falhar, nunca manda 2 vezes.
        const { data: marca, error: erroMarca } = await supabase
          .from('marketing_logs')
          .insert({ tipo: fluxo.logTipo, status: 'enviando', detalhes: { lead_id: lead.id } })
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
            templateName: modelo,
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: primeiroNome },
                  { type: 'text', text: segundo },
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
    }

    return json({ success: true, dry_run: !!dry_run, analisados, resultados })
  } catch (err: any) {
    console.error('simulador-clara-cron:', err)
    return json({ success: false, error: err.message }, 500)
  }
})
