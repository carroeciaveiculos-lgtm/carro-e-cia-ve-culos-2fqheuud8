import { createClient } from 'jsr:@supabase/supabase-js@2'

type SupabaseClient = ReturnType<typeof createClient>

// Nota do lead (0-100) e temperatura pela nota — paridade com o Skalo (08/12/2026,
// docs/plano-geracao-reversa-skalo.md itens 15 e A5).
//
// O que foi OBSERVADO no Skalo: temperatura pela nota (até 30 frio, 31 a 50 morno, acima de 50
// quente), "o que formou a nota" com linhas como "7 mensagens +33" e "última mensagem há 3 dias
// +10", e a nota que cai sozinha com o tempo. O que NÃO foi visto: os pesos exatos. Os pesos
// abaixo são calibração NOSSA, escolhida para que os cortes 30/50 façam sentido (um lead de
// anúncio com 1 mensagem e veículo fica frio; com 4 mensagens, morno; com 7+, quente).
//
// Achado 19/08/2026 (auditoria de leads quentes): `atualizar_estagio_lead` e `agendar_visita`
// praticamente nunca eram chamadas pela Clara, e os leads ficavam em temperatura='frio'. Por isso
// a nota e a temperatura são calculadas por CÓDIGO, a cada mensagem e uma vez por dia (queda por
// tempo), sem depender de a IA lembrar de chamar ferramenta.

export const CORTE_FRIO = 30 // até 30 = frio
export const CORTE_MORNO = 50 // 31 a 50 = morno; acima = quente

export interface EntradaScore {
  mensagensCliente: number
  diasDesdeUltimaMsgCliente: number | null // null = o cliente nunca escreveu
  temVeiculoInteresse: boolean
  temFormaPagamento: boolean
  temEmail: boolean
  temAgendamento: boolean
  veioDeAnuncio: boolean
}

export interface LinhaScore {
  motivo: string
  pontos: number
}

export type Temperatura = 'frio' | 'morno' | 'quente'

export function temperaturaPelaNota(score: number): Temperatura {
  if (score <= CORTE_FRIO) return 'frio'
  if (score <= CORTE_MORNO) return 'morno'
  return 'quente'
}

// Função pura: não toca no banco. Devolve a nota, a temperatura e o detalhe (o "o que formou a nota").
export function calcularScore(e: EntradaScore): {
  score: number
  temperatura: Temperatura
  detalhe: LinhaScore[]
} {
  const detalhe: LinhaScore[] = []
  const soma = (motivo: string, pontos: number) => {
    if (pontos !== 0) detalhe.push({ motivo, pontos })
  }

  // 5 pontos por mensagem do cliente, até 35 (7 mensagens).
  const pontosMsgs = Math.min(e.mensagensCliente * 5, 35)
  soma(
    `Cliente mandou ${e.mensagensCliente} mensagem${e.mensagensCliente === 1 ? '' : 's'}`,
    pontosMsgs,
  )

  // A recência é o que faz a nota CAIR com o tempo: sem mensagem nova, o bônus some.
  const d = e.diasDesdeUltimaMsgCliente
  if (d !== null && d <= 3) soma('Última mensagem do cliente há até 3 dias', 10)
  else if (d !== null && d <= 7) soma('Última mensagem do cliente há até 7 dias', 5)
  // Queda por inatividade (o Skalo faz a nota cair sozinha com o tempo; o valor exato é nosso).
  if (d !== null && d > 30) soma('Cliente sem responder há mais de 30 dias', -20)
  else if (d !== null && d > 14) soma('Cliente sem responder há mais de 14 dias', -10)

  if (e.temVeiculoInteresse) soma('Veículo de interesse identificado', 10)
  if (e.temFormaPagamento) soma('Forma de pagamento informada', 10)
  if (e.temEmail) soma('E-mail informado', 5)
  if (e.veioDeAnuncio) soma('Veio de anúncio', 5)
  if (e.temAgendamento) soma('Visita agendada', 40)

  const score = Math.max(
    0,
    Math.min(
      detalhe.reduce((t, l) => t + l.pontos, 0),
      100,
    ),
  )
  // Visita marcada é sempre quente (regra que já existia em agendar_visita).
  const temperatura = e.temAgendamento ? 'quente' : temperaturaPelaNota(score)
  return { score, temperatura, detalhe }
}

// Lê os sinais do banco, calcula e grava ai_score, score_detalhe e temperatura.
// Não mexe em `status` (a etapa do Kanban) e não reclassifica lead fechado ou perdido.
export async function recalcularAiScore(supabase: SupabaseClient, leadId: string): Promise<number> {
  const { data: lead } = await supabase
    .from('leads')
    .select(
      'veiculo_interesse, email, origem, utm_campaign, gclid, forma_pagamento, status, temperatura',
    )
    .eq('id', leadId)
    .maybeSingle()
  if (!lead) return 0

  const { count: mensagensCliente } = await supabase
    .from('conversation_history')
    .select('id', { count: 'exact', head: true })
    .eq('lead_id', leadId)
    .eq('sender', 'client')

  const { data: ultima } = await supabase
    .from('conversation_history')
    .select('created_at')
    .eq('lead_id', leadId)
    .eq('sender', 'client')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const { count: agendamentos } = await supabase
    .from('agendamentos_visita')
    .select('id', { count: 'exact', head: true })
    .eq('lead_id', leadId)

  const dias = ultima?.created_at
    ? Math.floor((Date.now() - new Date(ultima.created_at).getTime()) / 86_400_000)
    : null

  const r = calcularScore({
    mensagensCliente: mensagensCliente || 0,
    diasDesdeUltimaMsgCliente: dias,
    temVeiculoInteresse: !!lead.veiculo_interesse,
    temFormaPagamento: !!lead.forma_pagamento,
    temEmail: !!lead.email,
    temAgendamento: (agendamentos || 0) > 0,
    veioDeAnuncio:
      lead.origem === 'facebook_ads' ||
      lead.origem === 'instagram_ads' ||
      !!lead.gclid ||
      !!lead.utm_campaign,
  })

  const encerrado = lead.status === 'fechado' || lead.status === 'perdido'
  const atualiza: Record<string, unknown> = {
    ai_score: r.score,
    score_detalhe: r.detalhe,
    score_atualizado_em: new Date().toISOString(),
  }
  if (!encerrado && lead.temperatura !== r.temperatura) atualiza.temperatura = r.temperatura

  await supabase.from('leads').update(atualiza).eq('id', leadId)
  return r.score
}
