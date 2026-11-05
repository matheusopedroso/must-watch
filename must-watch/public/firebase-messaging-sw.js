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
/* o badge é o desenho que o Android põe na barra de status. Ele usa SÓ o recorte da imagem
   (alfa), então um PNG colorido vira uma mancha cinza: este é o "W" branco em fundo vazado. */
const BADGE = '/badge-96.png'
const VERSAO = 5

/* o endereço oficial (src/utils/dominio.js). O service worker do endereço antigo (quem ligou os
   avisos em mustwatch-app.web.app) abre os avisos no novo, não no antigo */
const SITE = 'https://mustwatch.com.br'
const DOMINIOS_ANTIGOS = ['mustwatch-app.web.app', 'mustwatch-app.firebaseapp.com']
function destinoOficial(link) {
  const base = DOMINIOS_ANTIGOS.includes(self.location.hostname) ? SITE : self.location.origin
  const url = new URL(link || '/', base)
  return DOMINIOS_ANTIGOS.includes(url.hostname) ? `${SITE}${url.pathname}${url.search}${url.hash}` : url.href
}

/* ------------------------------------------------------------------ *
 * Registro do último push recebido.
 *
 * Fica no Cache (a única coisa que o service worker e a página leem igual, sem IndexedDB).
 * Serve para separar de vez os dois casos quando "enviei e não chegou":
 *   tem registro  → o push CHEGOU neste aparelho; quem não mostrou foi o sistema
 *   não tem nada  → o push não chegou; o problema é o token/registro, não o aparelho
 * O app lê isso em Ajustes → Avisos (ver src/services/firebase/notificacoes.js).
 * ------------------------------------------------------------------ */
const CACHE_DIAGNOSTICO = 'mustwatch-avisos'
const URL_DIAGNOSTICO = '/__ultimo-push'

async function anotarPush(aviso, situacao) {
  try {
    const cache = await caches.open(CACHE_DIAGNOSTICO)
    const anterior = await cache.match(URL_DIAGNOSTICO).then((r) => (r ? r.json() : null)).catch(() => null)
    const corpo = {
      quando: Date.now(),
      titulo: aviso.titulo,
      corpo: aviso.corpo,
      situacao, // 'mostrado' | 'erro-ao-mostrar'
      total: Number(anterior?.total || 0) + 1,
    }
    await cache.put(URL_DIAGNOSTICO, new Response(JSON.stringify(corpo), {
      headers: { 'content-type': 'application/json' },
    }))
  } catch { /* sem cache: o diagnóstico é um extra, não pode derrubar o aviso */ }
}

/* avisa as abas abertas, para o app mostrar na hora sem precisar recarregar */
async function avisarAbas(aviso) {
  try {
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const aba of abas) aba.postMessage({ tipo: 'must-watch:push', aviso })
  } catch { /* nada a fazer */ }
}

/* o corpo do push vem em formatos um pouco diferentes conforme o envio: aceita os dois */
function lerAviso(evento) {
  let dados = {}
  try { dados = evento.data ? evento.data.json() : {} } catch { dados = {} }
  const n = dados.notification || {}
  const d = dados.data || {}
  const link = dados.fcmOptions?.link || n.click_action || d.link || '/'
  return {
    titulo: n.title || d.title || 'Must Watch',
    corpo: n.body || d.body || '',
    imagem: n.image || n.imageUrl || d.image || undefined,
    // o pôster da série no lugar do ícone do app: dá para saber de qual série é sem ler
    icone: d.icone || n.icon || ICONE,
    // só o aviso de episódio ganha botões (o teste do admin não tem o que marcar)
    acoes: d.acoes === '1',
    link,
    // a etiqueta impede dois avisos do mesmo episódio de empilhar; quando o servidor manda
    // uma própria (o teste do admin manda), é ela que vale — assim um teste nunca substitui
    // o anterior em silêncio
    etiqueta: d.tag || n.tag || link,
  }
}

self.addEventListener('push', (evento) => {
  const aviso = lerAviso(evento)
  /* aparece no Console quando se escolhe "firebase-messaging-sw.js" na caixa de contexto.
     Serve para separar "o push não chegou" de "chegou e o sistema não mostrou". */
  console.info('[Must Watch] push recebido:', aviso.titulo, '|', aviso.corpo || '(sem corpo)')

  evento.waitUntil((async () => {
    const opcoes = {
      body: aviso.corpo,
      icon: aviso.icone,
      badge: BADGE,
      // dois botões é o teto no Android; onde não houver suporte, eles somem sozinhos
      actions: aviso.acoes ? [
        { action: 'ver', title: 'Ver episódio' },
        { action: 'visto', title: 'Marcar como visto' },
      ] : [],
      tag: aviso.etiqueta,
      // sem isto, um aviso que substitui outro de mesma etiqueta troca o texto SEM apitar
      // nem aparecer na tela — parece que nada chegou
      renotify: true,
      vibrate: [120, 60, 120],
      timestamp: Date.now(),
      data: { link: aviso.link },
    }
    try {
      await self.registration.showNotification(aviso.titulo, { ...opcoes, image: aviso.imagem })
      await anotarPush(aviso, 'mostrado')
    } catch (erro) {
      // imagem grande/indisponível derruba o showNotification em alguns Androids: tenta sem ela
      console.warn('[Must Watch] não deu para mostrar com imagem, tentando sem:', erro)
      try {
        await self.registration.showNotification(aviso.titulo, opcoes)
        await anotarPush(aviso, 'mostrado')
      } catch (erro2) {
        console.error('[Must Watch] o sistema recusou o aviso:', erro2)
        await anotarPush(aviso, 'erro-ao-mostrar')
      }
    }
    await avisarAbas(aviso)
  })())
})

/*
 * Tocar no aviso: abre a página do episódio (ou traz a aba que já está aberta, se for do
 * mesmo endereço do link — no endereço antigo, abre o novo).
 * No botão "Marcar como visto" o destino leva ?visto=1 — quem marca é o app ao abrir a
 * página (ver EpisodioView), porque o service worker não tem a sessão para gravar sozinho.
 */
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const link = destinoOficial(evento.notification.data?.link || '/')
  const destino = evento.action === 'visto' ? `${link}${link.includes('?') ? '&' : '?'}visto=1` : link
  const origem = new URL(destino).origin
  evento.waitUntil((async () => {
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const aba of abas) {
      if (new URL(aba.url).origin === origem) {
        await aba.focus()
        return aba.navigate(destino).catch(() => {})
      }
    }
    return self.clients.openWindow(destino)
  })())
})

/* assume o controle assim que instala, sem esperar uma recarga */
self.addEventListener('install', () => { console.info(`[Must Watch] service worker dos avisos instalado (v${VERSAO})`); self.skipWaiting() })
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()))
