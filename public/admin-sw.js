// Service worker do /admin (17/09/2026; avisos por push em 13/12/2026).
//
// NÃO guarda cache nenhum de propósito: o CRM sempre precisa de dado ao vivo do
// Supabase, e um cache velho aqui seria pior que não instalar o app. Todo fetch
// passa direto pra rede, sem interceptar nada.
//
// Avisos de lead novo (13/12/2026): recebe o push mandado pela Edge Function
// push-avisos e mostra a notificação no celular (app na Tela de Início, iOS 16.4+)
// ou no computador. O conteúdo é só origem + horário + link pro painel — nunca
// nome, telefone ou CPF de cliente (regra LGPD da Adriana). O link abre o
// painel, que pede login se a sessão tiver acabado.
//
// Regra da Apple/Safari: todo push recebido PRECISA virar notificação visível,
// senão o Safari tira a permissão do site. Por isso há um texto padrão mesmo se
// o conteúdo vier vazio ou quebrado.
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', () => {
  // Intencionalmente vazio — sem event.respondWith() o navegador já deixa a
  // requisição seguir pra rede normalmente.
})

// Só aceita abrir páginas do próprio painel (nada de link externo vindo no push).
function caminhoSeguro(url) {
  return typeof url === 'string' && url.startsWith('/admin') ? url : '/admin/leads'
}

self.addEventListener('push', (event) => {
  let dados = {}
  try {
    dados = event.data ? event.data.json() : {}
  } catch {
    dados = {}
  }

  const titulo = typeof dados.titulo === 'string' && dados.titulo ? dados.titulo : 'Novo lead'
  const corpo =
    typeof dados.corpo === 'string' && dados.corpo
      ? dados.corpo
      : 'Chegou um lead novo. Toque para abrir o painel.'

  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: corpo,
      icon: '/painel-icone-192.png',
      badge: '/painel-icone-192.png',
      tag: typeof dados.tag === 'string' ? dados.tag : undefined,
      data: { url: caminhoSeguro(dados.url) },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const destino = new URL(
    caminhoSeguro(event.notification.data && event.notification.data.url),
    self.location.origin,
  ).href

  event.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const janela of janelas) {
        if (new URL(janela.url).pathname.startsWith('/admin') && 'focus' in janela) {
          await janela.focus()
          if ('navigate' in janela) {
            try {
              await janela.navigate(destino)
            } catch {
              // janela fora do controle deste service worker: só foca
            }
          }
          return
        }
      }
      await self.clients.openWindow(destino)
    })(),
  )
})
