// 20/12/2026 (Dryka: "Sim" ao item "trazer a imagem dos anúncios do Google para o monitoramento").
// Coleta do Google Ads para a aba Anúncios > Monitoramento. SÓ LEITURA (googleAds:search): não
// cria, não pausa e não muda nada nas campanhas. Mesmas credenciais da function google-ads-agent.
//
// O que vira "anúncio" na tela:
// - Pesquisa (texto): cada anúncio responsivo de pesquisa (ad_group_ad). Não tem imagem; o título
//   são os 3 primeiros títulos e o texto são as descrições. formato = 'outro' (tela: "Texto").
// - Performance Max: cada grupo de recursos (asset_group), que no padrão da loja é um veículo.
//   A imagem é a 1ª imagem quadrada do grupo (ou a horizontal), copiada para o R2.
//   anuncio_id leva o prefixo 'ag-' para não colidir com id de anúncio.
//
// "Conversa iniciada" no Google = conversões da ação cujo nome contém "Conversation started"
// (a ação que o Google cria para clique no WhatsApp). É a contagem do próprio Google, com a
// atribuição dele: NÃO somar com a da Meta como se fosse a mesma régua.
// Público (idade/sexo) do Google não é coletado: a Performance Max não informa.

const VERSAO_API = 'v25'
const ACAO_CONVERSA = /conversation started|conversa iniciada/i

export class ErroGoogle extends Error {}

interface Credenciais {
  developerToken: string
  clientId: string
  clientSecret: string
  refreshToken: string
  loginCustomerId: string
  customerId: string
}

export function credenciaisGoogle(): Credenciais | null {
  const c = {
    developerToken: Deno.env.get('GOOGLE_ADS_DEVELOPER_TOKEN') ?? '',
    clientId: Deno.env.get('GOOGLE_ADS_CLIENT_ID') ?? '',
    clientSecret: Deno.env.get('GOOGLE_ADS_CLIENT_SECRET') ?? '',
    refreshToken: Deno.env.get('GOOGLE_ADS_REFRESH_TOKEN') ?? '',
    loginCustomerId: (Deno.env.get('GOOGLE_ADS_LOGIN_CUSTOMER_ID') ?? '').replace(/-/g, ''),
    customerId: (Deno.env.get('GOOGLE_ADS_CUSTOMER_ID') ?? '').replace(/-/g, ''),
  }
  if (!c.developerToken || !c.clientId || !c.clientSecret || !c.refreshToken || !c.customerId)
    return null
  return c
}

async function tokenDeAcesso(c: Credenciais): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      refresh_token: c.refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  // Não devolve o corpo (pode ecoar dados da credencial); só o status.
  if (!res.ok) throw new ErroGoogle(`Google OAuth ${res.status}`)
  const data = await res.json()
  return data.access_token
}

// googleAds:search com paginação (nextPageToken), limite de segurança de 40 páginas.
async function gaql(c: Credenciais, token: string, query: string): Promise<any[]> {
  const linhas: any[] = []
  let pageToken: string | undefined
  for (let i = 0; i < 40; i++) {
    const res = await fetch(
      `https://googleads.googleapis.com/${VERSAO_API}/customers/${c.customerId}/googleAds:search`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'developer-token': c.developerToken,
          ...(c.loginCustomerId ? { 'login-customer-id': c.loginCustomerId } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(pageToken ? { query, pageToken } : { query }),
      },
    )
    if (!res.ok) {
      const corpo = await res.json().catch(() => null)
      const msg =
        corpo?.error?.details?.[0]?.errors?.[0]?.message ?? corpo?.error?.message ?? 'sem mensagem'
      throw new ErroGoogle(`Google Ads ${res.status}: ${msg}`)
    }
    const data = await res.json()
    linhas.push(...(data.results ?? []))
    pageToken = data.nextPageToken
    if (!pageToken) break
  }
  return linhas
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export interface ColetaGoogle {
  desempenho: {
    anuncio_id: string
    data: string
    gasto: number
    impressoes: number
    alcance: number
    cliques: number
    conversas: number
  }[]
  criativos: {
    anuncio_id: string
    nome: string | null
    campanha_id: string | null
    campanha_nome: string | null
    conjunto_id: string | null
    conjunto_nome: string | null
    formato: 'imagem' | 'outro'
    titulo: string | null
    texto: string | null
    imagemOriginal: string | null
    status: string | null
  }[]
}

export async function lerGoogle(desde: string, ate: string): Promise<ColetaGoogle | null> {
  const c = credenciaisGoogle()
  if (!c) return null
  const token = await tokenDeAcesso(c)
  const entre = `segments.date BETWEEN '${desde}' AND '${ate}'`

  const [anuncios, convAnuncios, grupos, convGrupos] = await Promise.all([
    gaql(
      c,
      token,
      `SELECT ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.status,
        ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions,
        ad_group.id, ad_group.name, campaign.id, campaign.name, segments.date,
        metrics.cost_micros, metrics.impressions, metrics.clicks
       FROM ad_group_ad WHERE ${entre} AND metrics.impressions > 0`,
    ),
    gaql(
      c,
      token,
      `SELECT ad_group_ad.ad.id, segments.date, segments.conversion_action_name, metrics.conversions
       FROM ad_group_ad WHERE ${entre} AND metrics.conversions > 0`,
    ),
    gaql(
      c,
      token,
      `SELECT asset_group.id, asset_group.name, asset_group.status, campaign.id, campaign.name,
        segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks
       FROM asset_group WHERE ${entre} AND metrics.impressions > 0`,
    ),
    gaql(
      c,
      token,
      `SELECT asset_group.id, segments.date, segments.conversion_action_name, metrics.conversions
       FROM asset_group WHERE ${entre} AND metrics.conversions > 0`,
    ),
  ])

  // conversas por chave "id|data", só da ação de conversa iniciada
  const conversas = new Map<string, number>()
  const somarConv = (id: string, linhas: any[], pegarId: (l: any) => string) => {
    for (const l of linhas) {
      if (!ACAO_CONVERSA.test(String(l?.segments?.conversionActionName ?? ''))) continue
      const chave = `${id}${pegarId(l)}|${l.segments.date}`
      conversas.set(chave, (conversas.get(chave) ?? 0) + num(l?.metrics?.conversions))
    }
  }
  somarConv('', convAnuncios, (l) => String(l?.adGroupAd?.ad?.id))
  somarConv('ag-', convGrupos, (l) => String(l?.assetGroup?.id))

  const desempenho: ColetaGoogle['desempenho'] = []
  const criativos = new Map<string, ColetaGoogle['criativos'][number]>()

  for (const l of anuncios) {
    const ad = l?.adGroupAd?.ad ?? {}
    const id = String(ad.id)
    desempenho.push({
      anuncio_id: id,
      data: l.segments.date,
      gasto: num(l?.metrics?.costMicros) / 1_000_000,
      impressoes: Math.round(num(l?.metrics?.impressions)),
      alcance: 0,
      cliques: Math.round(num(l?.metrics?.clicks)),
      conversas: Math.round(conversas.get(`${id}|${l.segments.date}`) ?? 0),
    })
    if (!criativos.has(id)) {
      const rsa = ad.responsiveSearchAd ?? {}
      const titulos = (rsa.headlines ?? []).map((h: any) => h?.text).filter(Boolean)
      const descricoes = (rsa.descriptions ?? []).map((d: any) => d?.text).filter(Boolean)
      criativos.set(id, {
        anuncio_id: id,
        nome: `${l?.adGroup?.name ?? 'Grupo'} · anúncio ${id}`,
        campanha_id: l?.campaign?.id ? String(l.campaign.id) : null,
        campanha_nome: l?.campaign?.name ?? null,
        conjunto_id: l?.adGroup?.id ? String(l.adGroup.id) : null,
        conjunto_nome: l?.adGroup?.name ?? null,
        formato: 'outro',
        titulo: titulos.length ? titulos.slice(0, 3).join(' | ').slice(0, 300) : null,
        texto: descricoes.length ? descricoes.join(' ').slice(0, 2000) : null,
        imagemOriginal: null,
        status: l?.adGroupAd?.status ?? null,
      })
    }
  }

  for (const l of grupos) {
    const id = `ag-${l?.assetGroup?.id}`
    desempenho.push({
      anuncio_id: id,
      data: l.segments.date,
      gasto: num(l?.metrics?.costMicros) / 1_000_000,
      impressoes: Math.round(num(l?.metrics?.impressions)),
      alcance: 0,
      cliques: Math.round(num(l?.metrics?.clicks)),
      conversas: Math.round(conversas.get(`${id}|${l.segments.date}`) ?? 0),
    })
    if (!criativos.has(id))
      criativos.set(id, {
        anuncio_id: id,
        nome: l?.assetGroup?.name ?? `Grupo ${id}`,
        campanha_id: l?.campaign?.id ? String(l.campaign.id) : null,
        campanha_nome: l?.campaign?.name ?? null,
        conjunto_id: null,
        conjunto_nome: null,
        formato: 'imagem',
        titulo: null,
        texto: null,
        imagemOriginal: null,
        status: l?.assetGroup?.status ?? null,
      })
  }

  // Imagem e textos dos grupos da Performance Max (lotes de 100 ids).
  const idsGrupos = [...criativos.keys()].filter((k) => k.startsWith('ag-')).map((k) => k.slice(3))
  for (let i = 0; i < idsGrupos.length; i += 100) {
    const lote = idsGrupos.slice(i, i + 100)
    const recursos = await gaql(
      c,
      token,
      `SELECT asset_group.id, asset_group_asset.field_type, asset_group_asset.status, asset.type,
        asset.image_asset.full_size.url, asset.text_asset.text
       FROM asset_group_asset WHERE asset_group.id IN (${lote.join(',')})
        AND asset.type IN ('IMAGE', 'TEXT')`,
    )
    const porGrupo = new Map<string, any[]>()
    for (const r of recursos) {
      if (r?.assetGroupAsset?.status === 'REMOVED') continue
      const g = String(r?.assetGroup?.id)
      porGrupo.set(g, [...(porGrupo.get(g) ?? []), r])
    }
    for (const [g, lista] of porGrupo) {
      const cr = criativos.get(`ag-${g}`)
      if (!cr) continue
      const tipo = (t: string) => lista.filter((r) => r?.assetGroupAsset?.fieldType === t)
      const imagem =
        tipo('SQUARE_MARKETING_IMAGE')[0] ??
        tipo('MARKETING_IMAGE')[0] ??
        tipo('PORTRAIT_MARKETING_IMAGE')[0]
      cr.imagemOriginal = imagem?.asset?.imageAsset?.fullSize?.url ?? null
      const titulos = tipo('HEADLINE')
        .map((r) => r?.asset?.textAsset?.text)
        .filter(Boolean)
      const descricoes = tipo('DESCRIPTION')
        .map((r) => r?.asset?.textAsset?.text)
        .filter(Boolean)
      if (titulos.length) cr.titulo = titulos.slice(0, 3).join(' | ').slice(0, 300)
      if (descricoes.length) cr.texto = descricoes.join(' ').slice(0, 2000)
    }
  }

  return { desempenho, criativos: [...criativos.values()] }
}
