// Consentimento de cookies (23/12/2026). Análise e anúncios (GTM, Google Analytics, Google Ads,
// pixels da Meta e Clarity) só carregam depois do "Aceitar". Quem carrega os scripts é o
// `cecCarregarRastreadores`, no index.html. Sem escolha gravada, nada carrega.
//
// A chave antiga (`clarity-consent`) não vale mais: o aviso daquela época não falava de anúncios.
export const CHAVE_CONSENTIMENTO = 'cec_cookies'
const CHAVE_ANTIGA = 'clarity-consent'
const CHAVE_ATRIBUICAO = 'cec_ad_attribution'
export const EVENTO_ABRIR_PREFERENCIAS = 'cec:abrir-cookies'

// Google (Analytics e Ads), Meta e Clarity.
const COOKIES_RASTREIO = /^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_clck|_clsk)/

export type EscolhaCookies = 'aceito' | 'recusado'

type JanelaRastreio = Window & {
  dataLayer?: unknown[]
  _fbqPending?: unknown[]
  cecRastreadoresCarregados?: boolean
  cecCarregarRastreadores?: () => void
}

export function lerEscolhaCookies(): EscolhaCookies | null {
  try {
    const valor = localStorage.getItem(CHAVE_CONSENTIMENTO)
    return valor === 'aceito' || valor === 'recusado' ? valor : null
  } catch {
    return null
  }
}

export const aceitouCookies = () => lerEscolhaCookies() === 'aceito'

function gravar(escolha: EscolhaCookies) {
  try {
    localStorage.setItem(CHAVE_CONSENTIMENTO, escolha)
    localStorage.removeItem(CHAVE_ANTIGA)
  } catch {
    // Navegador sem armazenamento: a escolha vale só nesta página.
  }
}

function apagarCookiesDeRastreio() {
  const partes = window.location.hostname.split('.')
  const dominios = partes.map((_, i) => partes.slice(i).join('.'))
  for (const item of document.cookie.split(';')) {
    const nome = item.split('=')[0].trim()
    if (!COOKIES_RASTREIO.test(nome)) continue
    const vencido = `${nome}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
    document.cookie = vencido
    for (const d of dominios) document.cookie = `${vencido}; domain=.${d}`
  }
}

export function aceitarCookies() {
  gravar('aceito')
  const w = window as JanelaRastreio
  if (w.cecRastreadoresCarregados) return
  // O que aconteceu antes do aceite não é enviado.
  w.dataLayer = []
  w._fbqPending = []
  w.cecCarregarRastreadores?.()
}

export function recusarCookies() {
  gravar('recusado')
  apagarCookiesDeRastreio()
  try {
    localStorage.removeItem(CHAVE_ATRIBUICAO)
  } catch {
    // Sem armazenamento, não há o que apagar.
  }
  // Script já carregado não sai da memória: só recarregar a página o desliga.
  if ((window as JanelaRastreio).cecRastreadoresCarregados) window.location.reload()
}

export const abrirPreferenciasCookies = () =>
  window.dispatchEvent(new Event(EVENTO_ABRIR_PREFERENCIAS))
