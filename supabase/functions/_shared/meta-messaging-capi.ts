// Conversions API da Meta para anúncio clique-para-WhatsApp (24/08/2026, refeita em 22/12/2026).
// Conta à Meta o que aconteceu com o lead (LeadSubmitted, QualifiedLead, Purchase), para o anúncio
// procurar gente parecida com quem compra. É separado do pixel do site.
//
// Por que foi refeita: de agosto a dezembro a Meta recusou todos os envios. Eles iam para o conjunto
// `carroecia_mensagens`, que não está ligado ao WhatsApp da loja, e levavam `page_id`, que é do
// Messenger. Para WhatsApp a Meta pede `whatsapp_business_account_id` e `ctwa_clid`, no conjunto
// ligado à própria conta do WhatsApp (GET /{conta}/dataset). Conferido em 22/12/2026 em
// developers.facebook.com/docs/marketing-api/conversions-api/business-messaging
//
// LGPD: vai só o código do clique que a própria Meta gerou. Nenhum telefone, nem codificado.

const CONTA_WHATSAPP = Deno.env.get('WHATSAPP_WABA_ID') || '1530053735172401'
const API_BASE = 'https://graph.facebook.com/v21.0'

export interface EventoMensagemParams {
  eventName: 'LeadSubmitted' | 'QualifiedLead' | 'Purchase'
  eventId: string
  ctwaClid?: string | null
  valor?: number | null
  moeda?: string
  testEventCode?: string
  /** Quando aconteceu de verdade. A Meta recusa evento com mais de 7 dias. */
  ocorridoEm?: Date
}

export interface RespostaMensagem {
  ok: boolean
  status: number
  body: any
}

let conjuntoEmMemoria: string | null = null

/** Só consulta. Criar o conjunto é um passo único e autorizado, nunca feito por aqui. */
async function buscarConjunto(token: string): Promise<{ id: string } | RespostaMensagem> {
  if (conjuntoEmMemoria) return { id: conjuntoEmMemoria }
  const res = await fetch(`${API_BASE}/${CONTA_WHATSAPP}/dataset`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const body = await res.json()
  if (!res.ok) return { ok: false, status: res.status, body }
  const id = body?.data?.[0]?.id ?? body?.id
  if (!id) {
    const error = 'Nada foi enviado: o WhatsApp da loja ainda não tem conjunto de dados na Meta.'
    return { ok: false, status: 424, body: { error } }
  }
  conjuntoEmMemoria = String(id)
  return { id: conjuntoEmMemoria }
}

export async function enviarEventoMensagem(
  params: EventoMensagemParams,
): Promise<RespostaMensagem> {
  const token = Deno.env.get('WHATSAPP_TOKEN') || ''
  if (!token) return { ok: false, status: 0, body: { error: 'WHATSAPP_TOKEN nao configurado' } }
  if (!params.ctwaClid) {
    const error = 'Nada foi enviado: o lead não tem o código do clique no anúncio.'
    return { ok: false, status: 422, body: { error } }
  }

  const conjunto = await buscarConjunto(token)
  if (!('id' in conjunto)) return conjunto

  const evento: Record<string, unknown> = {
    event_name: params.eventName,
    event_time: Math.floor((params.ocorridoEm?.getTime() ?? Date.now()) / 1000),
    action_source: 'business_messaging',
    messaging_channel: 'whatsapp',
    event_id: params.eventId,
    user_data: {
      whatsapp_business_account_id: CONTA_WHATSAPP,
      ctwa_clid: params.ctwaClid,
    },
  }
  if (params.valor !== undefined && params.valor !== null) {
    evento.custom_data = { currency: params.moeda || 'BRL', value: params.valor }
  }

  const corpo: Record<string, unknown> = { data: [evento] }
  if (params.testEventCode) corpo.test_event_code = params.testEventCode

  const res = await fetch(`${API_BASE}/${conjunto.id}/events`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  return { ok: res.ok, status: res.status, body: await res.json() }
}
