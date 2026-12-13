import { supabase } from '@/lib/supabase/client'

// Avisos de lead novo por push (13/12/2026). Ver docs/avisos-push.md.
// Fluxo: o navegador se inscreve no serviço de push dele (Apple, Google, Mozilla) com a chave
// PÚBLICA do servidor; o endereço gerado vai para a tabela push_inscricoes via push_inscrever();
// a Edge Function push-avisos manda o aviso quando entra lead.

const SW_URL = '/admin-sw.js'
const SW_SCOPE = '/admin/'
const MARCA_LOCAL = 'push-avisos-ativo'

export type SituacaoPush =
  | 'ativo'
  | 'desligado'
  | 'bloqueado'
  | 'iphone-precisa-instalar'
  | 'sem-suporte'

export function ehIphoneOuIpad(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

export function abertoPelaTelaDeInicio(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function pushSuportado(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Marca local usada pela tela de Leads para não repetir o aviso quando o push já cuida dele. */
export function pushAtivoNesteAparelho(): boolean {
  try {
    return localStorage.getItem(MARCA_LOCAL) === '1'
  } catch {
    return false
  }
}

function marcar(ativo: boolean) {
  try {
    if (ativo) localStorage.setItem(MARCA_LOCAL, '1')
    else localStorage.removeItem(MARCA_LOCAL)
  } catch {
    // modo privado: sem problema
  }
}

let registroEmCache: ServiceWorkerRegistration | null = null

async function registro(): Promise<ServiceWorkerRegistration> {
  // Guardado em memória para o toque em "Ativar" chegar ao subscribe sem espera (o Safari só
  // mostra o pedido de permissão se ele sair logo depois do toque).
  if (registroEmCache) return registroEmCache
  // getRegistration em vez de serviceWorker.ready: a tela /admin (sem barra no fim) fica fora do
  // escopo /admin/ e o "ready" nunca terminaria nela.
  const existente = await navigator.serviceWorker.getRegistration(SW_SCOPE)
  registroEmCache =
    existente || (await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }))
  return registroEmCache
}

export async function situacaoPush(): Promise<SituacaoPush> {
  if (ehIphoneOuIpad() && !abertoPelaTelaDeInicio()) return 'iphone-precisa-instalar'
  if (!pushSuportado()) return 'sem-suporte'
  if (Notification.permission === 'denied') return 'bloqueado'
  try {
    const reg = await registro()
    const sub = await reg.pushManager.getSubscription()
    marcar(!!sub && Notification.permission === 'granted')
    return sub && Notification.permission === 'granted' ? 'ativo' : 'desligado'
  } catch {
    return 'desligado'
  }
}

/** Busca a chave pública antes do toque, para o pedido de permissão sair direto do toque (exigência da Apple). */
export async function buscarChavePublica(): Promise<{ data: string | null; error: string | null }> {
  const { data, error } = await supabase.functions.invoke('push-avisos', {
    body: { acao: 'chave' },
  })
  if (error || !data?.chave_publica) {
    return { data: null, error: 'Os avisos por push ainda não foram ligados no servidor.' }
  }
  return { data: data.chave_publica as string, error: null }
}

function chaveParaBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const b64 = (base64url + pad).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const bytes = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

function nomeDoAparelho(): string {
  const ua = navigator.userAgent
  const sistema = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac/.test(ua)
            ? 'Mac'
            : 'Outro'
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : ''
  return navegador ? `${sistema} - ${navegador}` : sistema
}

/** Chamar DIRETO do clique/toque no botão. */
export async function ativarPush(chavePublica: string): Promise<{ error: string | null }> {
  try {
    const reg = await registro()
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chaveParaBytes(chavePublica),
    })
    const json = sub.toJSON()
    const { error } = await supabase.rpc(
      'push_inscrever' as never,
      {
        p_endpoint: json.endpoint,
        p_p256dh: json.keys?.p256dh,
        p_auth: json.keys?.auth,
        p_aparelho: nomeDoAparelho(),
      } as never,
    )
    if (error) {
      await sub.unsubscribe().catch(() => undefined)
      return { error: 'Não foi possível salvar este aparelho. Atualize a página e tente de novo.' }
    }
    marcar(true)
    return { error: null }
  } catch {
    if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      return {
        error: 'Os avisos foram bloqueados. Libere as notificações nos ajustes do aparelho.',
      }
    }
    return { error: 'Não foi possível ativar os avisos neste aparelho.' }
  }
}

export async function desativarPush(): Promise<{ error: string | null }> {
  try {
    const reg = await registro()
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.rpc('push_desinscrever' as never, { p_endpoint: sub.endpoint } as never)
      await sub.unsubscribe()
    }
    marcar(false)
    return { error: null }
  } catch {
    return { error: 'Não foi possível desligar os avisos agora. Tente de novo.' }
  }
}

export async function enviarTestePush(): Promise<{
  data: { enviados: number } | null
  error: string | null
}> {
  const { data, error } = await supabase.functions.invoke('push-avisos', {
    body: { acao: 'teste' },
  })
  if (error || !data?.success)
    return { data: null, error: 'O teste não foi enviado. Tente de novo em instantes.' }
  return { data: { enviados: Number(data.enviados) || 0 }, error: null }
}
