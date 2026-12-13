import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { getValidMLToken, fetchWithBackoff } from '../_shared/ml-client.ts'
import { registrarLeadPortal } from '../_shared/lead-portal.ts'

// Avisos (notificações) do Mercado Livre — reescrito em 07/12/2026, Fase 1 do plano de paridade
// com a Skalo (docs/plano-paridade-skalo.md).
//
// POR QUE MUDOU (verificado em 05/12/2026 na lista de avisos perdidos do próprio ML,
// GET /missed_feeds): a versão antiga exigia o cabeçalho `x-signature`, que o Mercado Livre NÃO
// manda nas notificações. Todo aviso era recusado com 401 "Missing x-signature header" (28 só
// num dia), inclusive leads de veículo com nome, telefone e e-mail. Além disso ela não tratava o
// tópico `vis_leads`, que é como o ML entrega os leads de veículo.
//
// COMO VALIDA AGORA (o aviso do ML só traz o endereço do recurso, nunca o dado em si):
// 1. `application_id` do aviso tem que ser o nosso app (o mesmo do token) e `user_id`, a nossa
//    conta de vendedor;
// 2. o recurso só é aceito se começar por `/vis/leads/` ou `/questions/`;
// 3. o dado é buscado no próprio Mercado Livre com o NOSSO token. Um aviso falso não consegue
//    inventar um lead: no máximo faz a gente consultar um recurso que não existe.
//
// Não manda mensagem ao cliente (a versão antiga mandava texto livre, que o WhatsApp recusa
// fora da janela de 24 h). O lead novo avisa a equipe pela regra do banco (aviso-lead-novo).
// CPF (`identification_number`) que vem no lead NÃO é gravado (LGPD, minimização).
//
// Sempre responde 200 rápido para avisos válidos: o ML reenvia o que recebe erro, e o registro
// em portal_leads_recebidos impede duplicar.

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

// Erro ao gravar (banco fora do ar, por exemplo) responde 500 para o ML reenviar o aviso mais tarde;
// a chave em portal_leads_recebidos foi liberada, então a nova tentativa grava normalmente.
const respostaDoResultado = (status: string) =>
  json({ ok: status !== 'erro', resultado: status }, status === 'erro' ? 500 : 200)

/** App do Mercado Livre dono do token: `APP_USR-<app_id>-<data>-<hash>-<user_id>`. */
function appIdDoToken(token: string): string {
  return token.split('-')[1] ?? ''
}

async function resolveVehicle(
  supabase: any,
  itemId: string | null | undefined,
): Promise<{ veiculoId: string | null; veiculoInteresse: string | null }> {
  if (!itemId) return { veiculoId: null, veiculoInteresse: null }

  const { data: listing } = await supabase
    .from('ml_listings')
    .select('veiculo_id')
    .eq('ml_item_id', itemId)
    .maybeSingle()
  if (!listing?.veiculo_id) return { veiculoId: null, veiculoInteresse: null }

  const { data: veiculo } = await supabase
    .from('veiculos')
    .select('marca, modelo, ano_modelo')
    .eq('id', listing.veiculo_id)
    .maybeSingle()

  return {
    veiculoId: listing.veiculo_id,
    veiculoInteresse: veiculo
      ? `${veiculo.marca} ${veiculo.modelo} ${veiculo.ano_modelo || ''}`.trim()
      : null,
  }
}

type ContatoPergunta = { nome: string | null; telefone: string | null; email: string | null }

/** Telefone do ML vem como { area_code, number } ou como texto ("+55 34 99999-0000"). */
function telefoneDoMl(p: any): string | null {
  if (!p) return null
  const bruto = typeof p === 'string' ? p : `${p.area_code ?? ''}${p.number ?? ''}`
  return bruto.replace(/\D/g, '').length >= 8 ? bruto : null
}

/**
 * Contato de quem fez a pergunta. 1º o `from` da própria pergunta; se faltar telefone e e-mail,
 * consulta o lead do comprador (documentação "Pessoas interessadas"). Nunca lança erro: qualquer
 * falha devolve o que já se tem. CPF/identificação não são lidos (LGPD).
 */
async function contatoDaPergunta(
  dado: any,
  sellerId: string | number | null | undefined,
  token: string,
): Promise<ContatoPergunta> {
  const nomeDe = (o: any) =>
    [o?.first_name, o?.last_name, o?.name].filter(Boolean).join(' ').trim() || null
  const contato: ContatoPergunta = {
    nome: nomeDe(dado.from),
    telefone: telefoneDoMl(dado.from?.phone),
    email: dado.from?.email ?? null,
  }
  if ((contato.telefone || contato.email) && contato.nome) return contato
  try {
    if (!sellerId || !dado.from?.id || !dado.item_id) return contato
    const dia = (d: Date) => d.toISOString().slice(0, 10)
    const criada = dado.date_created ? new Date(dado.date_created) : new Date()
    const de = new Date(criada.getTime() - 86_400_000)
    const ate = new Date(Math.max(Date.now(), criada.getTime()) + 86_400_000)
    const url =
      `https://api.mercadolibre.com/vis/users/${sellerId}/leads/buyers` +
      `?buyer_ids=${dado.from.id}&item_id=${dado.item_id}&contact_types=question` +
      `&date_from=${dia(de)}&date_to=${dia(ate)}&limit=5`
    const res = await fetchWithBackoff(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      console.error(`[ml-webhook] consulta do lead da pergunta: ML respondeu ${res.status}`)
      return contato
    }
    const corpo = await res.json()
    const comprador = (corpo?.results ?? []).find((r: any) => String(r.id) === String(dado.from.id))
    if (!comprador) return contato
    return {
      nome:
        contato.nome ?? (typeof comprador.name === 'string' ? comprador.name.trim() : null) ?? null,
      telefone: contato.telefone ?? telefoneDoMl(comprador.phone),
      email: contato.email ?? comprador.email ?? null,
    }
  } catch (e) {
    console.error('[ml-webhook] contato da pergunta:', e instanceof Error ? e.message : e)
    return contato
  }
}

const TIPO_CONTATO: Record<string, string> = {
  whatsapp: 'chamou no WhatsApp',
  call: 'pediu ligação',
  question: 'fez uma pergunta',
  visit_request: 'pediu para visitar',
  contact_request: 'pediu contato',
  reservation: 'quis reservar',
  quotations: 'pediu cotação',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const payload = await req.json().catch(() => null)
    const topic: string = payload?.topic ?? ''
    const resource: string = payload?.resource ?? ''
    if (!topic || !resource) return json({ error: 'aviso sem topic/resource' }, 400)

    const { token, error: tokenError } = await getValidMLToken(supabase)
    if (tokenError || !token) {
      // 500 de propósito: o ML reenvia e o aviso não se perde enquanto o token é renovado.
      console.error('[ml-webhook] sem token do ML')
      return json({ error: 'sem token do Mercado Livre' }, 500)
    }

    // Validação 1: aviso do nosso app e da nossa conta.
    const { data: cred } = await supabase
      .from('ml_credentials')
      .select('ml_user_id')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (String(payload.application_id ?? '') !== appIdDoToken(token)) {
      return json({ error: 'aviso de outro aplicativo' }, 401)
    }
    if (cred?.ml_user_id && String(payload.user_id ?? '') !== String(cred.ml_user_id)) {
      return json({ error: 'aviso de outra conta' }, 401)
    }

    // Validação 2: só os recursos que viram lead. O resto (items, preços...) é ignorado com 200.
    const ehLeadVeiculo = topic.startsWith('vis_leads') && resource.startsWith('/vis/leads/')
    const ehPergunta = topic === 'questions' && resource.startsWith('/questions/')
    if (!ehLeadVeiculo && !ehPergunta) return json({ ignorado: topic })

    // Validação 3: o dado vem do próprio Mercado Livre, com o nosso token.
    const detalhe = await fetchWithBackoff(`https://api.mercadolibre.com${resource}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!detalhe.ok) {
      console.error(`[ml-webhook] ${topic}: ML respondeu ${detalhe.status} ao buscar o recurso`)
      return json(
        { error: `recurso respondeu ${detalhe.status}` },
        detalhe.status >= 500 ? 500 : 200,
      )
    }
    const dado = await detalhe.json()

    if (ehLeadVeiculo) {
      // Formato verificado em 05/12/2026: id, name, email, phone, item_id, contact_type, status...
      const { veiculoId, veiculoInteresse } = await resolveVehicle(supabase, dado.item_id)
      const acao = TIPO_CONTATO[dado.contact_type] ?? `contato (${dado.contact_type ?? 'tipo?'})`
      const res = await registrarLeadPortal(supabase, {
        chave: `ml:${resource}`,
        origem: 'mercadolivre',
        externalId: String(dado.id ?? resource.split('/').pop()),
        nome: dado.name,
        telefone: telefoneDoMl(dado.phone),
        email: dado.email,
        veiculoId,
        veiculoInteresse: veiculoInteresse ?? (dado.item_id ? `Anúncio ${dado.item_id}` : null),
        observacao: `Mercado Livre: o cliente ${acao} no anúncio ${dado.item_id ?? ''}.`.trim(),
      })
      return respostaDoResultado(res.status)
    }

    // Pergunta no anúncio. 12/12/2026: a documentação oficial do ML mostra que o `from` da pergunta de
    // automóvel pode trazer nome, telefone e e-mail, e que /vis/users/{id}/leads/buyers devolve esses
    // dados também para leads do tipo `question` ("visíveis só para usuário logado"). Antes gravávamos
    // `telefone: null` por suposição. Agora tenta o `from`, depois a consulta do lead; se nada vier,
    // segue como antes (pergunta sem contato, a equipe responde no painel do ML).
    if (dado.status && dado.status !== 'UNANSWERED')
      return json({ ignorado: 'pergunta já respondida' })
    const { veiculoId, veiculoInteresse } = await resolveVehicle(supabase, dado.item_id)
    const contato = await contatoDaPergunta(dado, cred?.ml_user_id, token)
    const res = await registrarLeadPortal(supabase, {
      chave: `ml:${resource}`,
      origem: 'mercadolivre',
      externalId: `pergunta:${dado.id}`,
      nome: contato.nome ?? `Pergunta ML ${dado.from?.id ?? ''}`.trim(),
      email: contato.email,
      telefone: contato.telefone,
      veiculoId,
      veiculoInteresse: veiculoInteresse ?? (dado.item_id ? `Anúncio ${dado.item_id}` : null),
      temperatura: 'morno',
      permitirSemContato: true,
      observacao: `Pergunta no Mercado Livre (responder pelo painel do ML): ${String(dado.text ?? '').slice(0, 500)}`,
    })
    return respostaDoResultado(res.status)
  } catch (err: any) {
    console.error('[ml-webhook] erro:', err?.message)
    return json({ error: 'erro interno' }, 500)
  }
})
