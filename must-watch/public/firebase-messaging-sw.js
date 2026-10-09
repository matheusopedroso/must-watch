/*
 * Service worker do aviso de episódio novo (Firebase Cloud Messaging).
 *
 * É separado do service worker do PWA de propósito: o FCM registra este arquivo num escopo
 * próprio (/firebase-cloud-messaging-push-scope), então os dois convivem sem um atrapalhar o
 * outro — o cache offline do app continua exatamente como está.
 *
 * Não carrega o SDK do Firebase. O FCM entrega um Web Push comum, e tratar o evento "push"
 * na mão evita baixar ~100 KB de um CDN toda vez que o service worker instala (e evita que a
 * instalação falhe quando esse CDN não responde).
 */
const ICONE = '/icon-192.png'

/* o corpo do push vem em formatos um pouco diferentes conforme o envio: aceita os dois */
function lerAviso(evento) {
  let dados = {}
  try { dados = evento.data ? evento.data.json() : {} } catch { dados = {} }
  const n = dados.notification || {}
  const d = dados.data || {}
  return {
    titulo: n.title || d.title || 'Must Watch',
    corpo: n.body || d.body || '',
    imagem: n.image || n.imageUrl || d.image || undefined,
    link: dados.fcmOptions?.link || n.click_action || d.link || '/',
  }
}

self.addEventListener('push', (evento) => {
  const aviso = lerAviso(evento)
  /* aparece no Console quando se escolhe "firebase-messaging-sw.js" na caixa de contexto.
     Serve para separar "o push não chegou" de "chegou e o sistema não mostrou". */
  console.info('[Must Watch] push recebido:', aviso.titulo, '|', aviso.corpo || '(sem corpo)')
  evento.waitUntil(self.registration.showNotification(aviso.titulo, {
    body: aviso.corpo,
    icon: ICONE,
    badge: ICONE,
    image: aviso.imagem,
    tag: aviso.link, // dois avisos do mesmo episódio não empilham
    data: { link: aviso.link },
  }))
})

/* tocar no aviso: abre a página do episódio (ou traz a aba que já está aberta) */
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const destino = evento.notification.data?.link || '/'
  evento.waitUntil((async () => {
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const aba of abas) {
      if (new URL(aba.url).origin === self.location.origin) {
        await aba.focus()
        return aba.navigate(destino).catch(() => {})
      }
    }
    return self.clients.openWindow(destino)
  })())
})

/* assume o controle assim que instala, sem esperar uma recarga */
self.addEventListener('install', () => { console.info('[Must Watch] service worker dos avisos instalado'); self.skipWaiting() })
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()))
