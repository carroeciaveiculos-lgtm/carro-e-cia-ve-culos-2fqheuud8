// "Porteiro" do site (11/11/2026). A Cloudflare só chama este código quando o arquivo pedido NÃO
// existe — os arquivos que existem continuam saindo direto, sem passar por aqui.
//
// Por quê: sem ele, um pedido de /assets/<arquivo-que-não-existe>.js recebia o index.html com
// "200 OK" e, por causa do _headers, "guarde por 1 ano, immutable". Um iPhone que pedisse uma peça
// do sistema no meio de um deploy guardava a página no lugar do código e o painel travava
// ("Importing a module script failed"). Agora responde 404 sem cache, e o lazyWithRetry do App.tsx
// consegue recarregar a versão nova.
//
// 16/12/2026 — prévia do link de compartilhamento de veículo (pedido da Dryka). O wrangler.jsonc
// manda /s/* e /estoque/* passarem por aqui PRIMEIRO (run_worker_first):
//   - /s/<slug> é o link que o botão "Compartilhar" gera. Robô de prévia (WhatsApp, Facebook,
//     Instagram, Telegram...) recebe uma página curta com foto, título e preço (Open Graph);
//     pessoa é levada à página do carro com utm_source=compartilhamento, e o lead que vier dali
//     entra no CRM com origem "site_compartilhamento".
//   - /estoque/<id> redireciona para /estoque/<slug> quando o veículo tem slug.
//   - /estoque/<slug> mantém a prévia dos robôs de redes sociais e entrega a ficha aos outros
//     visitantes, com a URL canônica também no cabeçalho HTTP.
// Antes, /s/ era desviado (public/_redirects) para a Edge Function og-vehicle no domínio
// supabase.co, que a Supabase não deixa servir página: GET com text/html vira text/plain
// (https://supabase.com/docs/guides/functions/http-methods).
//
// Só lê colunas públicas do anúncio, com a chave pública do site — nenhum dado do proprietário.
//
// 24/12/2026 — páginas do site (pedido da Dryka: melhorar a busca no Google). O wrangler.jsonc
// deixou de devolver o index.html sozinho para qualquer endereço (not_found_handling "none").
// Arquivo que existe continua saindo direto, sem passar por aqui; abertura de página passa, e:
//   - página da lista (src/lib/seo-paginas.ts) já sai com título, descrição e endereço oficial
//     próprios no HTML, antes do JavaScript;
//   - endereço que não existe mostra a mesma tela "Página não encontrada", agora com o código 404
//     (antes era 200, e o Google podia guardar página inexistente);
//   - endereço antigo da lista REDIRECIONAMENTOS responde 301 para a página que ficou no lugar.
// PÁGINA NOVA em src/App.tsx precisa entrar em src/lib/seo-paginas.ts, senão responde 404.

import {
  normalizarCaminho,
  novoEndereco,
  paginaExiste,
  seoDaPagina,
  SITE_URL,
} from '../src/lib/seo-paginas'

interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> }
  SUPABASE_URL?: string
  SUPABASE_PUBLISHABLE_KEY?: string
}

interface VeiculoPrevia {
  id: string
  slug: string | null
  marca: string | null
  modelo: string | null
  ano_fabricacao: number | null
  ano_modelo: number | null
  preco_venda: number | string | null
  quilometragem: number | null
  combustivel: string | null
  cambio: string | null
  fotos: unknown
  is_zero_km: boolean | null
  nao_exibir_km: boolean | null
}

const SITE = SITE_URL
const NOME_LOJA = 'Carro e Cia Veículos'
const IMAGEM_PADRAO = `${SITE}/og-image.jpeg`
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]{0,200}$/i
const CAMPOS =
  'id,slug,marca,modelo,ano_fabricacao,ano_modelo,preco_venda,quilometragem,combustivel,cambio,fotos,is_zero_km,nao_exibir_km'

// Robôs que montam a prévia de link. "whatsapp" cobre o app; facebookexternalhit/facebot cobrem
// Facebook, Instagram e Messenger (e o iMessage, que se apresenta assim). Robôs de BUSCA
// (Google, Bing) ficam de fora de propósito: eles precisam da página completa do carro.
const ROBO =
  /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|linkedinbot|slackbot|discordbot|skypeuripreview|pinterest|redditbot|embedly|vkshare|snapchat/i

function escapar(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function preco(valor: number | string | null): string {
  const n = Number(valor)
  if (!valor || !Number.isFinite(n) || n <= 0) return 'Preço sob consulta'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(n)
}

function primeiraFoto(fotos: unknown): string {
  const lista = Array.isArray(fotos) ? fotos.filter((f) => typeof f === 'string' && f) : []
  const foto = (lista[0] as string | undefined) || ''
  if (!foto) return IMAGEM_PADRAO
  const url = foto.startsWith('http')
    ? foto.split('?')[0]
    : `https://imagens.carroeciamotors.com.br/logos-e-imagens/${foto}`
  // 1200x630 é o tamanho que WhatsApp/Facebook esperam; o serviço de imagem recorta no centro e
  // devolve um JPEG leve (o WhatsApp descarta miniatura pesada demais).
  return `https://images.weserv.nl/?url=${encodeURIComponent(url)}&w=1200&h=630&fit=cover&output=jpg&q=80`
}

async function buscarVeiculo(env: Env, chave: string): Promise<VeiculoPrevia | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return null
  if (!UUID.test(chave) && !SLUG_VALIDO.test(chave)) return null
  const filtro = UUID.test(chave) ? `id=eq.${chave}` : `slug=eq.${encodeURIComponent(chave)}`
  const url =
    `${env.SUPABASE_URL}/rest/v1/veiculos?select=${CAMPOS}&${filtro}` +
    '&status=eq.disponivel&exibir_no_site=eq.true&limit=1'
  try {
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(3000),
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
      },
    })
    if (!resp.ok) return null
    const linhas = (await resp.json()) as VeiculoPrevia[]
    return linhas[0] || null
  } catch {
    return null
  }
}

function paginaPrevia(v: VeiculoPrevia, urlCompartilhada: string): string {
  const ano = v.ano_modelo || v.ano_fabricacao || ''
  const titulo = `${v.marca || ''} ${v.modelo || ''} ${ano}`.replace(/\s+/g, ' ').trim()
  const partes: string[] = []
  if (v.is_zero_km) partes.push('0 km')
  else if (!v.nao_exibir_km && v.quilometragem && v.quilometragem > 0)
    partes.push(`${Number(v.quilometragem).toLocaleString('pt-BR')} km`)
  if (v.combustivel) partes.push(v.combustivel)
  if (v.cambio) partes.push(v.cambio)
  partes.push(preco(v.preco_venda))
  const descricao = `${partes.join(' · ')}. Carro e Cia Motors, Uberaba (MG). Financiamos e aceitamos troca.`
  const imagem = primeiraFoto(v.fotos)
  const pagina = `${SITE}/estoque/${v.slug || v.id}`
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>${escapar(titulo)} | Carro e Cia Motors</title>
<meta name="description" content="${escapar(descricao)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Carro e Cia Motors" />
<meta property="og:locale" content="pt_BR" />
<meta property="og:title" content="${escapar(titulo)}" />
<meta property="og:description" content="${escapar(descricao)}" />
<meta property="og:image" content="${escapar(imagem)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:type" content="image/jpeg" />
<meta property="og:url" content="${escapar(urlCompartilhada)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapar(titulo)}" />
<meta name="twitter:description" content="${escapar(descricao)}" />
<meta name="twitter:image" content="${escapar(imagem)}" />
<link rel="canonical" href="${escapar(pagina)}" />
</head>
<body><p><a href="${escapar(pagina)}">${escapar(titulo)}</a></p></body>
</html>`
}

async function linkCompartilhado(request: Request, env: Env, chave: string): Promise<Response> {
  const ehRobo = ROBO.test(request.headers.get('user-agent') || '')
  const v = await buscarVeiculo(env, chave)

  if (!ehRobo) {
    // Pessoa: vai para a página do carro (ou para o estoque, se ele foi vendido/saiu do site).
    // O utm_source fica guardado no navegador (capturarAtribuicaoAnuncio) e segue com o botão de
    // WhatsApp até o CRM.
    const destino = v ? `${SITE}/estoque/${encodeURIComponent(v.slug || v.id)}` : `${SITE}/estoque`
    const url = new URL(destino)
    url.searchParams.set('utm_source', 'compartilhamento')
    url.searchParams.set('utm_medium', 'link')
    return new Response(null, {
      status: 302,
      headers: { Location: url.toString(), 'Cache-Control': 'no-store' },
    })
  }

  if (!v) {
    return new Response(null, {
      status: 302,
      headers: { Location: `${SITE}/estoque`, 'Cache-Control': 'no-store' },
    })
  }
  return new Response(paginaPrevia(v, `${SITE}/s/${v.slug || v.id}`), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

// Pedaço do HTMLRewriter da Cloudflare que usamos (o projeto não instala os tipos do Workers).
interface ElementoHtml {
  setAttribute: (nome: string, valor: string) => void
  setInnerContent: (texto: string) => void
  remove: () => void
}
declare const HTMLRewriter: new () => {
  on: (
    seletor: string,
    acao: { element: (el: ElementoHtml) => void },
  ) => InstanceType<typeof HTMLRewriter>
  transform: (resposta: Response) => Response
}

interface Cabecalho {
  title: string
  description?: string
  canonical?: string
}

/** Entrega o index.html (o aplicativo) com o cabeçalho da página pedida. */
async function paginaDoSite(
  request: Request,
  env: Env,
  cabecalho: Cabecalho,
  status = 200,
): Promise<Response> {
  // Pedido novo, sem os cabeçalhos de cache do navegador: o conteúdo muda de página para página.
  const base = await env.ASSETS.fetch(
    new Request(new URL('/', request.url).toString(), { method: request.method }),
  )
  if (!base.ok) return base

  const { title, description, canonical } = cabecalho
  const conteudo = (valor?: string) => ({
    element: (el: ElementoHtml) => (valor ? el.setAttribute('content', valor) : el.remove()),
  })
  const resposta = new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(title) })
    .on('meta[name="description"]', conteudo(description))
    .on('meta[property="og:title"]', conteudo(title))
    .on('meta[property="og:description"]', conteudo(description))
    .on('meta[property="og:url"]', conteudo(canonical))
    .on('link[rel="canonical"]', {
      element: (el) => (canonical ? el.setAttribute('href', canonical) : el.remove()),
    })
    .transform(base)

  const headers = new Headers(resposta.headers)
  headers.delete('ETag')
  headers.set('Cache-Control', status === 200 ? 'no-cache' : 'no-store')
  if (status !== 200) headers.set('X-Robots-Tag', 'noindex')
  return new Response(resposta.body, { status, headers })
}

function abrirPagina(request: Request, env: Env, pathname: string): Promise<Response> {
  if (new URL(request.url).hostname.startsWith('hub.')) {
    return paginaDoSite(request, env, { title: NOME_LOJA })
  }
  if (!paginaExiste(pathname)) {
    return paginaDoSite(request, env, { title: `Página não encontrada | ${NOME_LOJA}` }, 404)
  }
  const caminho = normalizarCaminho(pathname)
  if (/^\/(admin|hub)(\/|$)/.test(caminho)) return paginaDoSite(request, env, { title: NOME_LOJA })
  return paginaDoSite(request, env, {
    ...(seoDaPagina(caminho) || { title: NOME_LOJA }),
    canonical: `${SITE}${caminho === '/' ? '/' : caminho}`,
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/assets/')) {
      return new Response('Arquivo não encontrado', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      })
    }

    const compartilhado = url.pathname.match(/^\/s\/([^/]+)\/?$/)
    if (compartilhado && request.method === 'GET') {
      return linkCompartilhado(request, env, decodeURIComponent(compartilhado[1]))
    }

    // O endereço anterior continua funcionando, inclusive em campanhas com parâmetros UTM.
    const paginaCarro = url.pathname.match(/^\/estoque\/([^/]+)\/?$/)
    if (paginaCarro && (request.method === 'GET' || request.method === 'HEAD')) {
      const v = await buscarVeiculo(env, paginaCarro[1])
      if (v) {
        const path = `/estoque/${encodeURIComponent(v.slug || v.id)}`
        const canonical = `${SITE}${path}`
        if (url.pathname !== path) {
          return new Response(null, {
            status: 301,
            headers: { Location: `${canonical}${url.search}`, 'Cache-Control': 'no-store' },
          })
        }

        if (request.method === 'GET' && ROBO.test(request.headers.get('user-agent') || '')) {
          return new Response(paginaPrevia(v, canonical), {
            status: 200,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'public, max-age=300',
              'X-Content-Type-Options': 'nosniff',
            },
          })
        }

        const nome = [v.marca, v.modelo, v.ano_modelo || v.ano_fabricacao].filter(Boolean).join(' ')
        const canonicalResponse = await paginaDoSite(request, env, {
          title: `${nome} à venda em Uberaba | ${NOME_LOJA}`,
          description: `Veja fotos e detalhes do ${nome}: ${preco(v.preco_venda)}. Financiamos e aceitamos troca.`,
          canonical,
        })
        canonicalResponse.headers.append('Link', `<${canonical}>; rel="canonical"`)
        return canonicalResponse
      }
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      // /sitemap.xml e outros desvios do public/_redirects são resolvidos pelos arquivos do site.
      const arquivo = await env.ASSETS.fetch(request)
      if (arquivo.status !== 404) return arquivo
      const novo = url.hostname.startsWith('hub.') ? undefined : novoEndereco(url.pathname)
      if (novo) {
        // Cache de 1 hora: se um destino mudar, o navegador não fica preso ao antigo.
        return new Response(null, {
          status: 301,
          headers: {
            Location: `${url.origin}${novo}${url.search}`,
            'Cache-Control': 'public, max-age=3600',
          },
        })
      }
      return abrirPagina(request, env, url.pathname)
    }
    return env.ASSETS.fetch(request)
  },
}
