import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { getValidNapistaToken } from '../_shared/napista-client.ts'
import { registrarLeadPortal } from '../_shared/lead-portal.ts'

// Leads do NaPista pela API (07/12/2026, Fase 1 do plano de paridade com a Skalo,
// docs/plano-paridade-skalo.md). Rede de segurança do e-mail: mesmo que o e-mail do lead não
// chegue, a lista oficial do NaPista é lida a cada rodada.
//
// GET /seller/{sellerId}/leads (verificado em 05/12/2026: 200, paginado, campos clientName,
// clientPhone, clientEmail, contactMessage, createdAt, vehiclePlate, vehicleVersion...).
//
// "Apenas novos" (decisão da Adriana, 06/12): só entram leads criados nas últimas JANELA_HORAS
// horas. O histórico (316 leads em 05/12) nunca é importado. A tabela portal_leads_recebidos
// impede criar o mesmo lead duas vezes, e a trava por telefone junta com o lead que veio por
// e-mail.
//
// Chamada pelo cron do banco com `x-internal-secret`. `{ "dry_run": true }` só conta.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-internal-secret',
}

const NAPISTA_API = 'https://api.napista.com.br/seller-inventory-api'
const JANELA_HORAS = 6
const MAX_PAGINAS = 3

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

interface LeadNapista {
  id: string | number
  clientName?: string | null
  clientPhone?: string | null
  clientEmail?: string | null
  contactMessage?: string | null
  createdAt?: string | null
  vehiclePlate?: string | null
  vehicleVersion?: string | null
}

async function veiculoPelaPlaca(supabase: any, placa: string | null | undefined) {
  const p = (placa || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (p.length < 7) return null
  const { data } = await supabase
    .from('veiculos')
    .select('id, marca, modelo, ano_modelo')
    .ilike('placa', p)
    .limit(1)
    .maybeSingle()
  return data
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const corpo = await req.json().catch(() => ({}))
  const dryRun = corpo?.dry_run === true

  const { token, sellerId, error } = await getValidNapistaToken(supabase)
  if (error || !token || !sellerId) return json({ error: error || 'sem token do NaPista' }, 502)

  const limite = Date.now() - JANELA_HORAS * 3600_000
  const recentes: LeadNapista[] = []
  let total = 0

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const resp = await fetch(
      `${NAPISTA_API}/seller/${encodeURIComponent(sellerId)}/leads?pageNumber=${pagina}`,
      { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
    )
    if (!resp.ok) return json({ error: `NaPista respondeu ${resp.status}` }, 502)
    const dados = await resp.json()
    const itens: LeadNapista[] = dados?.pageData ?? []
    total += itens.length
    for (const l of itens) {
      const criado = l.createdAt ? new Date(l.createdAt).getTime() : NaN
      if (!isNaN(criado) && criado >= limite) recentes.push(l)
    }
    const totalPaginas = Number(dados?.totalPages ?? 1)
    if (pagina + 1 >= totalPaginas) break
  }

  const c = {
    lidos: total,
    recentes: recentes.length,
    novos: 0,
    reaproveitados: 0,
    ja_processados: 0,
    erros: 0,
  }
  if (dryRun) return json({ ok: true, dry_run: true, ...c })

  for (const l of recentes) {
    const veiculo = await veiculoPelaPlaca(supabase, l.vehiclePlate)
    const interesse = veiculo
      ? `${veiculo.marca} ${veiculo.modelo} ${veiculo.ano_modelo || ''}`.trim()
      : l.vehicleVersion || null
    const res = await registrarLeadPortal(supabase, {
      chave: `napista:${l.id}`,
      origem: 'napista',
      externalId: String(l.id),
      nome: l.clientName,
      telefone: l.clientPhone,
      email: l.clientEmail,
      veiculoId: veiculo?.id ?? null,
      veiculoInteresse: interesse,
      observacao: l.contactMessage
        ? `Mensagem no NaPista: ${l.contactMessage.slice(0, 500)}`
        : null,
    })
    if (res.status === 'novo') c.novos++
    else if (res.status === 'reaproveitado') c.reaproveitados++
    else if (res.status === 'ja_processado') c.ja_processados++
    else {
      c.erros++
      console.error(`[napista-leads-sync] lead ${l.id}: ${res.erro}`)
    }
  }

  return json({ ok: true, ...c })
})
