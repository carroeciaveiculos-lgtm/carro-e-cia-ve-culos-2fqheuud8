// Conversões do CRM para o Google Ads pela Data Manager API (21/12/2026, Etapa 4 do funil).
// Vai só o id do clique (gclid), a data e o valor: nenhum dado pessoal, nem embaralhado.
// NÃO TESTADO contra o Google: o acesso atual pode não ter o escopo
// https://www.googleapis.com/auth/datamanager. Começa em `validateOnly`.
// https://developers.google.com/data-manager/api/devguides/events/google-ads/offline/send-events
import type { RespostaPlataforma } from './eventos-anuncio.ts'

const env = (nome: string) => Deno.env.get(nome) ?? ''
const soDigitos = (v: string) => v.replace(/\D/g, '')

export interface ConversaoGoogle {
  acaoId: string
  gclid: string
  idEvento: string
  ocorridoEm: Date
  valor?: number | null
  noLocal: boolean
  soValidar: boolean
}

export function montarPedidoGoogle(c: ConversaoGoogle, conta: string, contaGestora: string) {
  const conversao: Record<string, unknown> = {
    adIdentifiers: { gclid: c.gclid },
    eventTimestamp: c.ocorridoEm.toISOString(),
    transactionId: c.idEvento,
    eventSource: c.noLocal ? 'IN_STORE' : 'MESSAGE',
  }
  if (c.valor != null) {
    conversao.conversionValue = c.valor
    conversao.currency = 'BRL'
  }
  return {
    // Sem `consent` de propósito: não declaramos ao Google um consentimento que não foi coletado.
    destinations: [
      {
        operatingAccount: { accountType: 'GOOGLE_ADS', accountId: conta },
        ...(contaGestora && {
          loginAccount: { accountType: 'GOOGLE_ADS', accountId: contaGestora },
        }),
        productDestinationId: c.acaoId,
      },
    ],
    events: [conversao],
    validateOnly: c.soValidar,
  }
}

export async function enviarConversaoGoogle(c: ConversaoGoogle): Promise<RespostaPlataforma> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env('GOOGLE_ADS_CLIENT_ID'),
      client_secret: env('GOOGLE_ADS_CLIENT_SECRET'),
      refresh_token: env('GOOGLE_ADS_REFRESH_TOKEN'),
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(15_000),
  })
  const token = await tokenRes.json().catch(() => ({}))
  if (!tokenRes.ok || !token.access_token) {
    return { ok: false, status: tokenRes.status, body: { error: 'Login no Google recusado.' } }
  }
  const res = await fetch('https://datamanager.googleapis.com/v1/events:ingest', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(
      montarPedidoGoogle(
        c,
        soDigitos(env('GOOGLE_ADS_CUSTOMER_ID')),
        soDigitos(env('GOOGLE_ADS_LOGIN_CUSTOMER_ID')),
      ),
    ),
    signal: AbortSignal.timeout(20_000),
  })
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) }
}
