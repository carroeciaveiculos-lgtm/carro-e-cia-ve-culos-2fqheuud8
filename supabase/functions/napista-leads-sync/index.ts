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
  clientPhone?: unknown
  clientEmail?: string | null
  contactMessage?: string | null
  createdAt?: string | null
  vehiclePlate?: string | null
  vehicleVersion?: string | null
}

// 07/12/2026: na 1ª rodada real, clientPhone não veio como texto e o registro quebrou em
// `(telefone || '').replace is not a function` (2 leads; ambos entraram pelo e-mail). O formato
// real ainda não foi visto: aceita texto, número e objeto/lista com DDD + número. Quando não
// reconhece, loga só o tipo e as chaves (nunca o valor) e o lead entra sem telefone.
function telefoneComoTexto(valor: unknown, leadId: string | number): string | null {
  if (valor == null || valor === '') return null
  if (typeof valor === 'string') return valor
  if (typeof valor === 'number' || typeof valor === 'bigint') return String(valor)
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const t = telefoneComoTexto(item, leadId)
      if (t) return t
    }
    return null
  }
  if (typeof valor === 'object') {
    const o = valor as Record<string, unknown>
    const ddd = o.ddd ?? o.areaCode ?? o.area_code
    const num = o.number ?? o.numero ?? o.phone ?? o.phoneNumber ?? o.value
    if (num != null && (typeof num === 'string' || typeof num === 'number')) {
      return `${ddd != null ? String(ddd) : ''}${String(num)}`
    }
    console.warn(
      `[napista-leads-sync] lead ${leadId}: clientPhone em formato não reconhecido (objeto com chaves: ${Object.keys(o).join(', ')})`,
    )
    return null
  }
  console.warn(`[napista-leads-sync] lead ${leadId}: clientPhone do tipo ${typeof valor}`)
  return null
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
      telefone: telefoneComoTexto(l.clientPhone, l.id),
      email: l.clientEmail,
      veiculoId: veiculo?.id ?? null,
      veiculoInteresse: interesse,
      observacao: l.contactMessage
        ? `Mensagem no NaPista: ${l.contactMessage.slice(0, 500)}`
        : null,
    })
    // 17/12/2026 (Dryka): a mensagem do cliente também aparece na conversa (Conversador) como NOTA
    // INTERNA, como no chat da OLX. Não grava de novo se a mesma mensagem já está numa nota do lead
    // (o mesmo cliente pode chegar também pelo e-mail da NaPista).
    const mensagem = l.contactMessage?.trim()
    if (mensagem && (res.status === 'novo' || res.status === 'reaproveitado') && res.leadId) {
      const { data: notas } = await supabase
        .from('conversation_history')
        .select('message_text')
        .eq('lead_id', res.leadId)
        .eq('sender', 'internal_note')
        .order('created_at', { ascending: false })
        .limit(50)
      const trecho = mensagem.slice(0, 200)
      const jaTem = (notas ?? []).some((n) => (n.message_text ?? '').includes(trecho))
      if (!jaTem) {
        const { error: erroNota } = await supabase.from('conversation_history').insert({
          lead_id: res.leadId,
          sender: 'internal_note',
          message_text: `Mensagem do cliente no NaPista (veio pelo portal, não pelo WhatsApp): ${mensagem.slice(0, 1000)}`,
        })
        if (erroNota) console.error('[napista-leads-sync] nota da mensagem:', erroNota.message)
      }
    }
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
