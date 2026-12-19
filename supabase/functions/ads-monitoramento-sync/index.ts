import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { getR2PublicUrl, uploadToR2 } from '../_shared/r2-storage.ts'

// 18/12/2026 (Dryka: "sim, começar a Fase 2 do monitoramento de campanhas"). Coleta diária dos
// números dos anúncios da Meta para a aba Anúncios > Monitoramento. SÓ LEITURA na Meta (GET):
// não cria, não pausa e não muda nada nas campanhas.
//
// Grava (service role):
// - ads_desempenho_diario: por anúncio e por dia, gasto, impressões, alcance, cliques no link e
//   conversas iniciadas (onsite_conversion.messaging_conversation_started_7d, a métrica que a
//   Dryka escolheu como "funcionou");
// - ads_criativos: nome, campanha, conjunto, formato (imagem/carrossel/vídeo), título, texto e a
//   imagem do criativo copiada para o R2 (o link da Meta expira);
// - ads_publico_diario: a conta inteira por dia, quebrada por idade x sexo e por posicionamento.
// Nenhum dado de cliente entra aqui: a Meta só devolve números agregados.
//
// Corpo (POST, com x-internal-secret): { dias?: 1..90 (padrão 3), dry_run?: boolean }.
// dry_run lê a Meta e devolve só as contagens, sem gravar nada e sem copiar imagens.
//
// REGRA PERMANENTE (Adriana): nunca usar a conta antiga "Ca - Carro e Cia" (act_515820120462587).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const META_API_BASE = 'https://graph.facebook.com/v20.0'
const CONTA_PROIBIDA = '515820120462587'
const ACAO_CONVERSA = 'onsite_conversion.messaging_conversation_started_7d'
const FUSO = 'America/Sao_Paulo'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

class ErroMeta extends Error {}

async function metaGet(
  token: string,
  endpoint: string,
  params: Record<string, string> = {},
): Promise<any> {
  const url = new URL(`${META_API_BASE}/${endpoint}`)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  url.searchParams.set('access_token', token)
  const res = await fetch(url.toString())
  if (!res.ok) {
    // Não devolve o corpo inteiro (pode ecoar parâmetros); só a mensagem de erro da Meta.
    const corpo = await res.json().catch(() => null)
    throw new ErroMeta(`Meta ${res.status}: ${corpo?.error?.message ?? 'erro sem mensagem'}`)
  }
  return res.json()
}

// Segue paging.next até acabar (limite de segurança de 40 páginas).
async function metaGetTodas(
  token: string,
  endpoint: string,
  params: Record<string, string>,
): Promise<any[]> {
  const linhas: any[] = []
  let pagina = await metaGet(token, endpoint, params)
  for (let i = 0; i < 40; i++) {
    linhas.push(...(pagina?.data ?? []))
    const proxima: string | undefined = pagina?.paging?.next
    if (!proxima) break
    const res = await fetch(proxima)
    if (!res.ok) throw new ErroMeta(`Meta ${res.status} na paginação`)
    pagina = await res.json()
  }
  return linhas
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function conversasDe(linha: any): number {
  const acao = (linha?.actions ?? []).find((a: any) => a?.action_type === ACAO_CONVERSA)
  return Math.round(num(acao?.value))
}

function cliquesDe(linha: any): number {
  return Math.round(num(linha?.inline_link_clicks ?? linha?.clicks))
}

function dataBR(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(d)
}

interface InfoCriativo {
  formato: 'imagem' | 'carrossel' | 'video' | 'outro'
  titulo: string | null
  texto: string | null
  imagemOriginal: string | null
  hash: string | null
  status: string | null
  nome: string | null
}

function lerCriativo(ad: any): InfoCriativo {
  const c = ad?.creative ?? {}
  const spec = c.object_story_spec ?? {}
  const link = spec.link_data ?? {}
  const video = spec.video_data ?? {}
  const filhos: any[] = link.child_attachments ?? []
  const feed = c.asset_feed_spec ?? {}

  let formato: InfoCriativo['formato'] = 'outro'
  if (filhos.length > 1) formato = 'carrossel'
  else if (spec.video_data || c.video_id || c.object_type === 'VIDEO') formato = 'video'
  else if (link.picture || link.image_hash || c.image_url || c.image_hash) formato = 'imagem'
  else if ((feed.videos ?? []).length) formato = 'video'
  else if ((feed.images ?? []).length) formato = 'imagem'

  const primeiroFilho = filhos[0] ?? {}
  const imagemOriginal =
    c.image_url ||
    video.image_url ||
    link.picture ||
    primeiroFilho.picture ||
    c.thumbnail_url ||
    null
  const hash =
    imagemOriginal && imagemOriginal !== c.thumbnail_url
      ? null
      : link.image_hash ||
        primeiroFilho.image_hash ||
        c.image_hash ||
        feed.images?.[0]?.hash ||
        null

  const titulo =
    link.name || video.title || c.title || feed.titles?.[0]?.text || primeiroFilho.name || null
  const texto = link.message || video.message || c.body || feed.bodies?.[0]?.text || null

  return {
    formato,
    titulo: titulo ? String(titulo).slice(0, 300) : null,
    texto: texto ? String(texto).slice(0, 2000) : null,
    imagemOriginal,
    hash,
    status: ad?.effective_status ?? null,
    nome: ad?.name ?? null,
  }
}

// Copia a imagem do criativo para o R2 com nome fixo por anúncio (não duplica a cada rodada).
async function copiarImagemParaR2(anuncioId: string, url: string): Promise<string | null> {
  try {
    const chave = `ads-criativos/meta/${anuncioId}.jpg`
    // 19/12/2026: NÃO usar HeadObject do SDK aqui. No Edge Runtime ele derrubou a função inteira
    // ("unexpected end of file", erro fora do try) na 1ª coleta. Confere pelo link público.
    const publico = getR2PublicUrl(chave)
    const jaExiste = await fetch(publico, { method: 'HEAD' }).catch(() => null)
    if (jaExiste?.ok) return publico
    const res = await fetch(url)
    if (!res.ok) return null
    const tipo = res.headers.get('content-type') || 'image/jpeg'
    if (!tipo.startsWith('image/')) return null
    await uploadToR2(chave, await res.blob(), tipo)
    return getR2PublicUrl(chave)
  } catch (e) {
    console.error('Falha ao copiar imagem do criativo para o R2:', anuncioId, e)
    return null
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  const token = Deno.env.get('META_ADS_TOKEN') ?? ''
  const conta = (Deno.env.get('META_AD_ACCOUNT_ID') ?? '').replace(/^act_/, '')
  if (!token || !conta) return json({ error: 'META_ADS_TOKEN ou META_AD_ACCOUNT_ID ausente' }, 500)
  if (conta === CONTA_PROIBIDA) return json({ error: 'Conta de anúncio não permitida' }, 400)

  try {
    const corpo = await req.json().catch(() => ({}))
    const dryRun = corpo?.dry_run === true
    const dias = Math.min(90, Math.max(1, Math.round(num(corpo?.dias) || 3)))

    const hoje = new Date()
    const ate = dataBR(hoje)
    const desde = dataBR(new Date(hoje.getTime() - (dias - 1) * 24 * 60 * 60 * 1000))
    const periodo = JSON.stringify({ since: desde, until: ate })

    // 1) Números por anúncio e por dia.
    const porAnuncio = await metaGetTodas(token, `act_${conta}/insights`, {
      level: 'ad',
      time_increment: '1',
      time_range: periodo,
      fields:
        'ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,clicks,inline_link_clicks,actions',
      limit: '500',
    })

    // 2) Público da conta: idade x sexo e posicionamento, por dia.
    const [porIdadeSexo, porPosicao] = await Promise.all([
      metaGetTodas(token, `act_${conta}/insights`, {
        level: 'account',
        time_increment: '1',
        time_range: periodo,
        breakdowns: 'age,gender',
        fields: 'spend,impressions,clicks,inline_link_clicks,actions',
        limit: '500',
      }),
      metaGetTodas(token, `act_${conta}/insights`, {
        level: 'account',
        time_increment: '1',
        time_range: periodo,
        breakdowns: 'publisher_platform,platform_position',
        fields: 'spend,impressions,clicks,inline_link_clicks,actions',
        limit: '500',
      }),
    ])

    // 3) Criativo de cada anúncio que apareceu (lotes de 50 ids por chamada).
    const ids = [...new Set(porAnuncio.map((l) => String(l.ad_id)).filter(Boolean))]
    const anuncios: Record<string, any> = {}
    for (let i = 0; i < ids.length; i += 50) {
      const lote = ids.slice(i, i + 50)
      const r = await metaGet(token, '', {
        ids: lote.join(','),
        fields:
          'name,effective_status,creative{object_type,image_url,image_hash,thumbnail_url,title,body,video_id,object_story_spec,asset_feed_spec}',
      })
      Object.assign(anuncios, r ?? {})
    }

    const meta: Record<
      string,
      {
        campanha_id: string
        campanha_nome: string
        conjunto_id: string
        conjunto_nome: string
        nome: string
      }
    > = {}
    for (const l of porAnuncio) {
      meta[String(l.ad_id)] = {
        campanha_id: l.campaign_id,
        campanha_nome: l.campaign_name,
        conjunto_id: l.adset_id,
        conjunto_nome: l.adset_name,
        nome: l.ad_name,
      }
    }

    const criativos = ids.map((id) => ({ id, ...lerCriativo(anuncios[id]) }))

    // Imagens de carrossel/feed que só vêm como hash: busca a URL no banco de imagens da conta.
    const hashes = [...new Set(criativos.filter((c) => c.hash).map((c) => c.hash as string))]
    const urlPorHash: Record<string, string> = {}
    for (let i = 0; i < hashes.length; i += 50) {
      const r = await metaGet(token, `act_${conta}/adimages`, {
        hashes: JSON.stringify(hashes.slice(i, i + 50)),
        fields: 'hash,url',
      })
      for (const img of r?.data ?? []) if (img?.hash && img?.url) urlPorHash[img.hash] = img.url
    }

    const linhasDesempenho = porAnuncio.map((l) => ({
      plataforma: 'meta',
      anuncio_id: String(l.ad_id),
      data: l.date_start,
      gasto: num(l.spend),
      impressoes: Math.round(num(l.impressions)),
      alcance: Math.round(num(l.reach)),
      cliques: cliquesDe(l),
      conversas: conversasDe(l),
      atualizado_em: new Date().toISOString(),
    }))

    const linhasPublico = [
      ...porIdadeSexo.map((l) => ({
        plataforma: 'meta',
        data: l.date_start,
        dimensao: 'idade_sexo',
        chave: `${l.age ?? '?'}|${l.gender ?? '?'}`,
        gasto: num(l.spend),
        impressoes: Math.round(num(l.impressions)),
        cliques: cliquesDe(l),
        conversas: conversasDe(l),
        atualizado_em: new Date().toISOString(),
      })),
      ...porPosicao.map((l) => ({
        plataforma: 'meta',
        data: l.date_start,
        dimensao: 'posicionamento',
        chave: `${l.publisher_platform ?? '?'}|${l.platform_position ?? '?'}`,
        gasto: num(l.spend),
        impressoes: Math.round(num(l.impressions)),
        cliques: cliquesDe(l),
        conversas: conversasDe(l),
        atualizado_em: new Date().toISOString(),
      })),
    ]

    const resumo = {
      periodo: { desde, ate, dias },
      linhas_desempenho: linhasDesempenho.length,
      anuncios: ids.length,
      linhas_publico: linhasPublico.length,
      formatos: criativos.reduce<Record<string, number>>((acc, c) => {
        acc[c.formato] = (acc[c.formato] ?? 0) + 1
        return acc
      }, {}),
      com_imagem: criativos.filter((c) => c.imagemOriginal || (c.hash && urlPorHash[c.hash]))
        .length,
      gasto_total: Math.round(linhasDesempenho.reduce((s, l) => s + l.gasto, 0) * 100) / 100,
      conversas_total: linhasDesempenho.reduce((s, l) => s + l.conversas, 0),
    }

    if (dryRun) return json({ ok: true, dry_run: true, ...resumo })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // Números primeiro; imagens por último, para uma falha de imagem não perder os números.
    const erros: string[] = []
    for (let i = 0; i < linhasDesempenho.length; i += 500) {
      const { error } = await supabase
        .from('ads_desempenho_diario')
        .upsert(linhasDesempenho.slice(i, i + 500), { onConflict: 'plataforma,anuncio_id,data' })
      if (error) erros.push(`desempenho: ${error.message}`)
    }
    for (let i = 0; i < linhasPublico.length; i += 500) {
      const { error } = await supabase
        .from('ads_publico_diario')
        .upsert(linhasPublico.slice(i, i + 500), { onConflict: 'plataforma,data,dimensao,chave' })
      if (error) erros.push(`publico: ${error.message}`)
    }

    // Criativos: copia a imagem só de quem ainda não tem imagem guardada.
    const { data: existentes } = await supabase
      .from('ads_criativos')
      .select('anuncio_id, imagem_url')
      .eq('plataforma', 'meta')
      .in('anuncio_id', ids.length ? ids : ['-'])
    const imagemGuardada = new Map((existentes ?? []).map((e: any) => [e.anuncio_id, e.imagem_url]))

    let imagensCopiadas = 0
    const linhasCriativos = []
    for (const c of criativos) {
      let imagem = imagemGuardada.get(c.id) ?? null
      if (!imagem) {
        const origem = (c.hash ? urlPorHash[c.hash] : null) || c.imagemOriginal
        if (origem) {
          imagem = await copiarImagemParaR2(c.id, origem)
          if (imagem) imagensCopiadas++
        }
      }
      const m = meta[c.id]
      linhasCriativos.push({
        plataforma: 'meta',
        anuncio_id: c.id,
        nome: c.nome ?? m?.nome ?? null,
        campanha_id: m?.campanha_id ?? null,
        campanha_nome: m?.campanha_nome ?? null,
        conjunto_id: m?.conjunto_id ?? null,
        conjunto_nome: m?.conjunto_nome ?? null,
        formato: c.formato,
        titulo: c.titulo,
        texto: c.texto,
        imagem_url: imagem,
        status: c.status,
        atualizado_em: new Date().toISOString(),
      })
    }

    if (linhasCriativos.length) {
      const { error } = await supabase
        .from('ads_criativos')
        .upsert(linhasCriativos, { onConflict: 'plataforma,anuncio_id' })
      if (error) erros.push(`criativos: ${error.message}`)
    }
    return json(
      { ok: erros.length === 0, ...resumo, imagens_copiadas: imagensCopiadas, erros },
      erros.length ? 500 : 200,
    )
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('ads-monitoramento-sync:', msg)
    return json({ ok: false, error: msg }, e instanceof ErroMeta ? 502 : 500)
  }
})
