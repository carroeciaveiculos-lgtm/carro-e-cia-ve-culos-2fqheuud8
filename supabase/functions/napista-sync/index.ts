import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { getValidNapistaToken } from '../_shared/napista-client.ts'
import {
  LIMITE_DESCRICAO_PORTAIS,
  buscarFraseFinal,
  montarDescricao,
} from '../_shared/descricao-anuncio.ts'

// Produção desde 18/08/2026 — ver docs/integracao-napista.md.
const BASE = 'https://api.napista.com.br/seller-inventory-api'

function buildOfferPayload(veiculo: any, mapeamento: any, fraseFinal: string) {
  return {
    versionId: mapeamento.napista_version_id,
    // Até 800 caracteres, sempre terminando na frase fixa (30/09/2026).
    description: montarDescricao(
      veiculo.descricao || `${veiculo.marca} ${veiculo.modelo}`,
      LIMITE_DESCRICAO_PORTAIS,
      fraseFinal,
    ),
    modelYear: Number(veiculo.ano_modelo) || Number(veiculo.ano_fabricacao),
    manufacturedYear: Number(veiculo.ano_fabricacao) || Number(veiculo.ano_modelo),
    mileage: Math.round(Number(veiculo.quilometragem) || 0),
    armoured: false,
    price: Math.round(Number(veiculo.preco_venda) || 0),
    plate: veiculo.placa || undefined,
    fuelType: mapeamento.codigo_combustivel,
    color: mapeamento.codigo_cor,
    transmissionType: mapeamento.codigo_cambio,
    numberOfDoors: veiculo.portas ? Number(veiculo.portas) : undefined,
  }
}

async function enviarFotos(
  token: string,
  sellerId: string,
  offerId: string,
  fotos: string[],
): Promise<{ enviadas: number; error?: string }> {
  // Limite real do NaPista: 10 fotos por anúncio — não documentado, achado
  // testando ao vivo (14/08/2026). Acima disso, a API rejeita a lista
  // INTEIRA com 412 "The maximum number of photos in this Offer has been
  // reached!", não só as fotos excedentes.
  const list = fotos
    .filter((url) => typeof url === 'string' && url)
    .slice(0, 10)
    .map((url, order) => ({ url, order }))
  if (list.length === 0) return { enviadas: 0 }
  const res = await fetch(`${BASE}/seller/${sellerId}/offer/${offerId}/photos/url`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ list }),
  })
  if (!res.ok) return { enviadas: 0, error: `Fotos: HTTP ${res.status} — ${await res.text()}` }
  return { enviadas: list.length }
}

// Achado 18/08/2026, testando ao vivo em produção: POST /offer cria o
// anúncio como DRAFT — fica invisível pro público até um PUT separado em
// /offer/{offerId}/PUBLISHED. Sem essa chamada, "criar" nunca publicava de
// verdade (25 anúncios reais ficaram todos em rascunho até serem
// publicados manualmente). Chamada depois do upload de fotos, pra não
// publicar um anúncio ainda sem foto nenhuma.
async function publicarOferta(
  token: string,
  sellerId: string,
  offerId: string,
): Promise<{ publicado: boolean; error?: string }> {
  const res = await fetch(`${BASE}/seller/${sellerId}/offer/${offerId}/PUBLISHED`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok)
    return { publicado: false, error: `Publicar: HTTP ${res.status} — ${await res.text()}` }
  return { publicado: true }
}

const atender = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    const body = await req.json().catch(() => ({}))
    const specificVeiculoId = body.veiculo_id

    const { token, sellerId, error: tokenError } = await getValidNapistaToken(supabase)
    if (!token || !sellerId) {
      return new Response(
        JSON.stringify({ error: tokenError || 'Sem token/sellerId do NaPista' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const { data: napistaPlataforma } = await supabase
      .from('plataformas')
      .select('id')
      .eq('slug', 'napista')
      .maybeSingle()

    // Achado 25/08/2026 (pedido da Adriana): retry manual de um veiculo
    // especifico (via botao "Sincronizar" na tela) nao incluia status
    // 'error' - clicar em retry num veiculo que ja tinha falhado antes
    // simplesmente nao encontrava nenhuma linha e nao fazia nada,
    // silenciosamente. So inclui 'error' quando ha um veiculo_id especifico
    // (retry manual) - a varredura geral do cron continua sem re-tentar
    // erro sozinha, pra nao ficar reprocessando veiculo genuinamente
    // bloqueado (ex: sem mapeamento) a cada 30min sem necessidade.
    const statusAceitos = specificVeiculoId
      ? ['agendado', 'pending_create', 'pending_update', 'pending_close', 'error']
      : ['agendado', 'pending_create', 'pending_update', 'pending_close']

    let pubQuery = supabase
      .from('estoque_publicacoes')
      .select('id, veiculo_id, platform, status, post_id, created_at')
      .eq('platform', 'napista')
      .in('status', statusAceitos)
      .order('created_at', { ascending: false })

    if (specificVeiculoId) pubQuery = pubQuery.eq('veiculo_id', specificVeiculoId)

    const { data: pendingPubsBrutos } = await pubQuery.limit(50)
    if (!pendingPubsBrutos || pendingPubsBrutos.length === 0) {
      return new Response(JSON.stringify({ success: true, processed: 0 }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Achado real 26/08/2026 (Fit LX, Hilux): mais de uma linha pendente SEM
    // post_id ainda (ex.: 3 tentativas de erro acumuladas de quando nunca
    // chegou a criar, ou duas gravações do formulário quase simultâneas)
    // fazia esta function processar cada linha como uma criação SEPARADA —
    // publicando o mesmo carro várias vezes de verdade. Dedup só entre
    // linhas SEM post_id (candidatas a criar um anúncio novo) — linhas com
    // post_id são ofertas JÁ criadas de verdade (ex.: duas pending_close de
    // ofertas duplicadas antigas) e cada uma continua sendo processada,
    // porque apontam pra anúncios reais diferentes.
    const maisRecenteCriacaoPorVeiculo = new Map<string, (typeof pendingPubsBrutos)[number]>()
    const idsCancelados: string[] = []
    for (const pub of pendingPubsBrutos) {
      if (pub.post_id) continue
      const existente = maisRecenteCriacaoPorVeiculo.get(pub.veiculo_id)
      if (!existente) {
        maisRecenteCriacaoPorVeiculo.set(pub.veiculo_id, pub)
      } else {
        idsCancelados.push(pub.id)
      }
    }
    if (idsCancelados.length > 0) {
      await supabase
        .from('estoque_publicacoes')
        .update({ status: 'cancelado' })
        .in('id', idsCancelados)
    }
    const idsCanceladosSet = new Set(idsCancelados)
    const pendingPubs = pendingPubsBrutos.filter((pub) => !idsCanceladosSet.has(pub.id))

    const results: any[] = []
    const anunciosEncerrados = new Set<string>()
    for (const pub of pendingPubs) {
      // Retirada (25/12/2026): vem ANTES da checagem de catálogo de propósito. Encerrar só precisa
      // do código do anúncio; ver o mesmo trecho no wm-sync (caso da RAM Rampage vendida).
      if (pub.status === 'pending_close') {
        if (!pub.post_id || anunciosEncerrados.has(pub.post_id)) continue
        try {
          const res = await fetch(`${BASE}/seller/${sellerId}/offer/${pub.post_id}/UNPUBLISHED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}` },
          })
          if (!res.ok) {
            const errText = await res.text()
            results.push({ id: pub.id, status: 'error', error: `HTTP ${res.status} — ${errText}` })
            continue
          }
          anunciosEncerrados.add(pub.post_id)
          // Todas as linhas que apontam para esse mesmo anúncio saem juntas.
          await supabase
            .from('estoque_publicacoes')
            .update({ status: 'despublicado' })
            .eq('veiculo_id', pub.veiculo_id)
            .eq('platform', 'napista')
            .eq('post_id', pub.post_id)
          const { count: outrasPublicadas } = await supabase
            .from('estoque_publicacoes')
            .select('id', { count: 'exact', head: true })
            .eq('veiculo_id', pub.veiculo_id)
            .eq('platform', 'napista')
            .eq('status', 'publicado')
          if (!outrasPublicadas) {
            await supabase
              .from('veiculos')
              .update({ publicado_napista: false })
              .eq('id', pub.veiculo_id)
          }
          results.push({ id: pub.id, status: 'closed' })
        } catch (err: any) {
          results.push({ id: pub.id, status: 'error', error: err.message })
        }
        continue
      }

      const { data: veiculo } = await supabase
        .from('veiculos')
        .select('*')
        .eq('id', pub.veiculo_id)
        .maybeSingle()

      if (!veiculo) {
        await supabase
          .from('estoque_publicacoes')
          .update({ status: 'error', erro_msg: 'Veículo não encontrado' })
          .eq('id', pub.id)
        results.push({ id: pub.id, status: 'error', error: 'Veículo não encontrado' })
        continue
      }

      const { data: mapeamento } = await supabase
        .from('napista_mapeamento_veiculos')
        .select('*')
        .eq('veiculo_id', veiculo.id)
        .maybeSingle()

      if (!mapeamento || mapeamento.status_sincronizacao !== 'mapeado') {
        const msg =
          'Veículo sem mapeamento de catálogo NaPista confirmado (marca/modelo/versão/cor/câmbio/combustível). Publicação bloqueada até mapear — ver aba NaPista em /admin/portais.'
        await supabase
          .from('estoque_publicacoes')
          .update({ status: 'error', erro_msg: msg })
          .eq('id', pub.id)
        results.push({ id: pub.id, status: 'error', error: msg })
        continue
      }

      const payload = buildOfferPayload(veiculo, mapeamento, await buscarFraseFinal(supabase))
      const fotosVeiculo: string[] = Array.isArray(veiculo.fotos) ? veiculo.fotos : []

      try {
        // 'error' sem post_id ainda nunca chegou a criar oferta nenhuma -
        // trata igual pending_create. 'error' com post_id ja existente
        // trata igual pending_update (tentativa de atualizacao anterior
        // que falhou, mas a oferta ja existe do lado do NaPista).
        if (
          pub.status === 'pending_create' ||
          pub.status === 'agendado' ||
          (pub.status === 'error' && !pub.post_id)
        ) {
          const res = await fetch(`${BASE}/seller/${sellerId}/offer`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const data = await res.json().catch(() => ({}))
          if (res.ok && data.id) {
            await supabase
              .from('napista_mapeamento_veiculos')
              .update({ napista_offer_id: data.id })
              .eq('id', mapeamento.id)
            const fotosResultado = await enviarFotos(token, sellerId, data.id, fotosVeiculo)
            const publicacaoResultado = await publicarOferta(token, sellerId, data.id)
            await supabase
              .from('estoque_publicacoes')
              .update({
                status: 'publicado',
                post_id: data.id,
                publicado_em: new Date().toISOString(),
                erro_msg: publicacaoResultado.publicado
                  ? null
                  : `Anúncio criado mas ficou em rascunho — ${publicacaoResultado.error}`,
              })
              .eq('id', pub.id)
            await supabase.from('veiculos').update({ publicado_napista: true }).eq('id', veiculo.id)
            results.push({
              id: pub.id,
              status: 'created',
              offerId: data.id,
              fotos: fotosResultado,
              publicado: publicacaoResultado.publicado,
            })
          } else {
            const msg = `HTTP ${res.status} — ${JSON.stringify(data)}`
            await supabase
              .from('estoque_publicacoes')
              .update({ status: 'error', erro_msg: msg })
              .eq('id', pub.id)
            results.push({ id: pub.id, status: 'error', error: msg })
          }
        } else if ((pub.status === 'pending_update' || pub.status === 'error') && pub.post_id) {
          const res = await fetch(`${BASE}/seller/${sellerId}/offer/${pub.post_id}`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          if (res.ok) {
            await supabase
              .from('estoque_publicacoes')
              .update({ status: 'publicado', erro_msg: null })
              .eq('id', pub.id)
            // Sempre reenvia — o endpoint de fotos sobrescreve a lista inteira,
            // então "atualizar" significa mandar a lista atual de novo, não só
            // as novas (diferente do wm-sync, que só manda se a Webmotors não
            // tiver nenhuma foto ainda).
            const fotosResultado = await enviarFotos(token, sellerId, pub.post_id, fotosVeiculo)
            results.push({ id: pub.id, status: 'updated', fotos: fotosResultado })
          } else {
            const errText = await res.text()
            const msg = `HTTP ${res.status} — ${errText}`
            await supabase
              .from('estoque_publicacoes')
              .update({ status: 'error', erro_msg: msg })
              .eq('id', pub.id)
            results.push({ id: pub.id, status: 'error', error: msg })
          }
        }
      } catch (err: any) {
        results.push({ id: pub.id, status: 'error', error: err.message })
      }
    }

    if (napistaPlataforma) {
      const logs = results.map((r) => ({
        plataforma_id: napistaPlataforma.id,
        veiculo_id: pendingPubs.find((p) => p.id === r.id)?.veiculo_id,
        acao:
          r.status === 'created'
            ? 'create'
            : r.status === 'updated'
              ? 'update'
              : r.status === 'closed'
                ? 'close'
                : 'error',
        status: r.status === 'error' ? 'erro' : 'success',
        mensagem: r.error || `NaPista sync ${r.status}`,
        metadata: { offerId: r.offerId },
      }))
      if (logs.length > 0) await supabase.from('sync_log').insert(logs)
    }

    return new Response(JSON.stringify({ success: true, processed: results.length, results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
}

// ── Batimento (15/12/2026) ─────────────────────────────────────────────────────────────────
// O robô roda a cada 10 min, mas só escreve no sync_log quando há anúncio para mexer. Para o
// painel não acusar "parado" com o robô funcionando, cada rodada anota em integracao_batimentos
// (uma linha por portal, sobrescrita). Sem dado de cliente. Falha aqui nunca derruba a rodada.
// Fica dentro da pasta da função de propósito: mexer em _shared/ republica todas as functions.
const PORTAL_BATIMENTO = 'napista'

async function baterPonto(res: Response): Promise<void> {
  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: plataforma } = await admin
      .from('plataformas')
      .select('id')
      .eq('slug', PORTAL_BATIMENTO)
      .maybeSingle()
    if (!plataforma?.id) return
    const ok = res.status < 400
    const detalhe = ok
      ? null
      : `HTTP ${res.status}: ${(
          await res
            .clone()
            .text()
            .catch(() => '')
        ).slice(0, 300)}`
    await admin.from('integracao_batimentos').upsert({
      plataforma_id: plataforma.id,
      ultima_execucao: new Date().toISOString(),
      resultado: ok ? 'ok' : 'erro',
      detalhe,
      intervalo_esperado_min: 10,
    })
  } catch (e) {
    console.error('batimento:', e instanceof Error ? e.message : e)
  }
}

Deno.serve(async (req: Request) => {
  const res = await atender(req)
  if (req.method !== 'OPTIONS') await baterPonto(res)
  return res
})
