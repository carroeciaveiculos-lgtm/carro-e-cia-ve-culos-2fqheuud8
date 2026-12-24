import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { fetchWithBackoff, getValidMLToken } from '../_shared/ml-client.ts'
import { decidir, type AnuncioML } from './regras.ts'

// 24/12/2026 (Dryka autorizou): conferência diária dos anúncios do Mercado Livre.
// Achado do dia: 6 carros apareciam como publicados no CRM, mas o Mercado Livre já tinha encerrado os
// anúncios. O CRM só descobria isso ao tentar atualizar, e não guardava o motivo.
//
// SÓ LEITURA no Mercado Livre (GET): nunca cria, republica, edita, pausa ou encerra anúncio.
// No CRM, grava a situação e o motivo em ml_listings e corrige veiculos.publicado_mercadolivre.
// `dry_run: true` só mostra o que mudaria. Só `x-internal-secret` (cron ou ensaio).

const ML = 'https://api.mercadolibre.com'
const CAMPOS = 'id,status,sub_status,date_created,start_time,stop_time,last_updated,listing_type_id'
const LOTE = 5

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const registrar = (status: string, payload: unknown) =>
    supabase
      .from('logs_integracao')
      .insert({ portal: 'mercadolivre_conferencia', status, payload_erro: payload })

  let ensaio = false
  try {
    const corpo = await req.json().catch(() => ({}))
    ensaio = corpo?.dry_run === true

    const { token, error: erroToken } = await getValidMLToken(supabase)
    if (erroToken || !token) throw new Error(`Sem acesso ao Mercado Livre: ${erroToken}`)
    const cabecalho = { headers: { Authorization: `Bearer ${token}` } }

    const { data: linhas, error } = await supabase
      .from('ml_listings')
      .select(
        'id, veiculo_id, ml_item_id, status, veiculos!inner(marca, modelo, status, publicado_mercadolivre)',
      )
      .not('ml_item_id', 'is', null)
      .eq('veiculos.status', 'disponivel')
    if (error) throw error

    const anuncios = new Map<string, AnuncioML>()
    const falhas: string[] = []
    const ids = (linhas ?? []).map((l: any) => l.ml_item_id as string)
    // Um GET por anúncio: a leitura em lote (/items?ids=) responde 410 (testado em 24/12/2026).
    for (let i = 0; i < ids.length; i += LOTE) {
      await Promise.all(
        ids.slice(i, i + LOTE).map(async (id) => {
          try {
            const res = await fetchWithBackoff(`${ML}/items/${id}?attributes=${CAMPOS}`, cabecalho)
            const item = await res.json().catch(() => null)
            if (res.ok && item?.id && item?.status) anuncios.set(id, item)
            else falhas.push(`${id}: ${res.status} ${item?.message ?? ''}`.trim())
          } catch {
            falhas.push(`${id}: sem resposta`)
          }
        }),
      )
    }
    if (ids.length && !anuncios.size) {
      throw new Error(
        `O Mercado Livre não devolveu nenhum anúncio: ${falhas.slice(0, 3).join(' | ')}`,
      )
    }

    const agora = new Date().toISOString()
    const resultado: any[] = []
    for (const l of (linhas ?? []) as any[]) {
      const ml = anuncios.get(l.ml_item_id)
      // Sem resposta clara do Mercado Livre não se conclui nada: a ficha fica como está.
      if (!ml) continue
      const d = decidir(l.status, ml)
      const mudaPublicado = l.veiculos.publicado_mercadolivre !== d.publicado
      if (!ensaio) {
        // `.eq('status', l.status)`: se o robô de envio mexeu na linha neste meio-tempo, vale o dele.
        const { data: gravou, error: e1 } = await supabase
          .from('ml_listings')
          .update({
            status: d.status,
            situacao_ml: d.situacao,
            motivo_ml: d.motivo,
            encerrado_em: d.encerradoEm,
            conferido_em: agora,
          })
          .eq('id', l.id)
          .eq('status', l.status)
          .eq('ml_item_id', l.ml_item_id)
          .select('id')
        if (e1) throw e1
        if (mudaPublicado && gravou?.length) {
          const { error: e2 } = await supabase
            .from('veiculos')
            .update({ publicado_mercadolivre: d.publicado })
            .eq('id', l.veiculo_id)
          if (e2) throw e2
        }
      }
      resultado.push({
        veiculo_id: l.veiculo_id,
        veiculo: `${l.veiculos.marca} ${l.veiculos.modelo}`,
        anuncio: l.ml_item_id,
        crm_antes: l.status,
        crm_depois: d.status,
        publicado: d.publicado,
        corrigiu_publicado: mudaPublicado,
        motivo: d.motivo,
        ml: {
          status: ml.status,
          sub_status: ml.sub_status,
          date_created: ml.date_created,
          stop_time: ml.stop_time,
          last_updated: ml.last_updated,
          listing_type_id: ml.listing_type_id,
        },
      })
    }

    // Quantos anúncios o pacote ainda permite. Informativo: falha aqui não derruba a conferência.
    let pacote: unknown = null
    // Anúncios no ar na conta que nenhum veículo do CRM aponta (duplicado ou carro que já saiu).
    let sem_vinculo: unknown = null
    try {
      const eu = await (await fetchWithBackoff(`${ML}/users/me?attributes=id`, cabecalho)).json()
      const r = await fetchWithBackoff(
        `${ML}/users/${eu.id}/classifieds_promotion_packs?package_content=ALL`,
        cabecalho,
      )
      pacote = r.ok ? await r.json() : { indisponivel: r.status }

      const b = await fetchWithBackoff(
        `${ML}/users/${eu.id}/items/search?status=active&search_type=classifieds&limit=100`,
        cabecalho,
      )
      if (!b.ok) sem_vinculo = { indisponivel: b.status }
      else {
        const noAr = await b.json()
        const soltos = ((noAr.results ?? []) as string[]).filter((id) => !ids.includes(id))
        sem_vinculo = {
          total_no_ar: noAr.paging?.total ?? null,
          anuncios: await Promise.all(
            soltos.slice(0, 20).map(async (id) => {
              const i = await fetchWithBackoff(
                `${ML}/items/${id}?attributes=id,title,price,status,date_created`,
                cabecalho,
              )
              return i.ok ? await i.json() : { id, indisponivel: i.status }
            }),
          ),
        }
      }
    } catch {
      pacote ??= { indisponivel: 'erro' }
      sem_vinculo ??= { indisponivel: 'erro' }
    }

    const resumo = {
      ensaio,
      conferidos: resultado.length,
      no_ar: resultado.filter((r) => r.publicado).length,
      fora_do_ar: resultado.filter((r) => !r.publicado).length,
      corrigidos: resultado.filter((r) => r.corrigiu_publicado).length,
      falhas,
      pacote,
      sem_vinculo,
      resultado,
    }
    await registrar(falhas.length ? 'partial' : 'success', resumo)
    return json(resumo)
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : JSON.stringify(e)
    await registrar('error', { ensaio, error: mensagem })
    return json({ error: mensagem }, 500)
  }
})
