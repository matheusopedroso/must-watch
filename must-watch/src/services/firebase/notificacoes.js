/*
 * Aviso de episódio novo no celular (Firebase Cloud Messaging), etapa 2 dos Avisos.
 *
 * Por aparelho: o token fica em `usuarios/{uid}/aparelhos/{token}`. Um aparelho = um token;
 * desligar apaga só o deste aparelho (os outros continuam recebendo).
 * Por conta: `avisosPush/{uid}` guarda a lista enxuta do que a pessoa acompanha, que é o
 * que a rotina diária lê (functions/notificacoes.js). Só quem LIGOU tem esse documento —
 * quem não ligou não custa leitura nenhuma no servidor.
 *
 * O SDK do FCM só é baixado quando a pessoa liga de verdade.
 */
import { firebaseConfigurado, garantirUsuarioFirebase, obterAppFirebase, obterContextoFirestore } from './base.js'
import { guardarTokenDoAparelho, tokenDesteAparelho } from '@/utils/tokenPush'

const CHAVE_VAPID = import.meta.env.VITE_FIREBASE_VAPID_KEY || ''
// fica em /public e trata o push na mão (sem SDK): ver o comentário lá
const SW_URL = '/firebase-messaging-sw.js'
const SW_ESCOPO = '/firebase-cloud-messaging-push-scope'

/* o navegador tem o que é preciso? (iPhone só com o app na tela inicial, iOS 16.4+) */
/*
 * Por que NÃO dá para ligar neste navegador (ou null, se der).
 * Devolve o motivo em vez de só "não dá": sem isso, "Indisponível" cobre cinco causas
 * bem diferentes e ninguém descobre qual é sem abrir o console.
 */
export function motivoIndisponivel() {
  if (typeof window === 'undefined') return 'sem-janela'
  if (!('Notification' in window)) return 'sem-notificacao'
  if (!('serviceWorker' in navigator)) return 'sem-service-worker'
  if (!('PushManager' in window)) return 'sem-push'
  if (!window.isSecureContext) return 'sem-https'
  if (!firebaseConfigurado) return 'sem-firebase'
  if (!CHAVE_VAPID) return 'sem-chave'
  return null
}

export const suportaAvisosPush = () => motivoIndisponivel() === null

/* o pedido de token conversa com o servidor do Google; sem rede ele ficaria pendurado
   para sempre e o botão congelaria em "Um instante…" */
const TEMPO_LIMITE_MS = 20_000
const comLimite = (promessa, ms = TEMPO_LIMITE_MS) => Promise.race([
  promessa,
  new Promise((_, rejeitar) => setTimeout(() => rejeitar(new Error('demorou demais')), ms)),
])

export const permissaoAvisos = () => (typeof Notification === 'undefined' ? 'indisponivel' : Notification.permission)

/* este aparelho já está ligado? (o token guardado é só deste navegador — utils/tokenPush.js) */
export { tokenDesteAparelho }

/*
 * register() devolve o registro assim que ele existe, mas o service worker ainda pode estar
 * instalando — e pedir o token nesse meio-tempo falha com "no active Service Worker".
 * Por isso esperamos ele ficar ativo antes de seguir.
 */
async function registrarServiceWorker() {
  const existente = await navigator.serviceWorker.getRegistration(SW_ESCOPO)
  const registro = existente || await navigator.serviceWorker.register(SW_URL, { scope: SW_ESCOPO })
  // aparelho que já tinha uma versão antiga do arquivo só troca se a gente pedir: sem isto,
  // uma correção no service worker dos avisos pode ficar meses sem chegar no celular
  if (existente) await comLimite(registro.update(), 8_000).catch(() => {})
  if (registro.active) return registro
  const instalando = registro.installing || registro.waiting
  if (instalando) {
    await new Promise((resolve) => {
      if (instalando.state === 'activated') return resolve()
      instalando.addEventListener('statechange', () => { if (instalando.state === 'activated') resolve() })
    })
  }
  return registro
}

function descreverAparelho() {
  const ua = navigator.userAgent || ''
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone/iPad'
  if (/Android/i.test(ua)) return 'Android'
  if (/Macintosh/i.test(ua)) return 'Mac'
  if (/Windows/i.test(ua)) return 'Windows'
  return 'Outro'
}

/*
 * Liga neste aparelho: pede a permissão, pega o token e guarda.
 * → { ok, motivo }  motivo: 'sem-suporte' | 'negada' | 'sem-token' | 'erro'
 */
export async function ligarAvisosPush() {
  if (!suportaAvisosPush()) return { ok: false, motivo: 'sem-suporte' }

  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') return { ok: false, motivo: 'negada' }

  try {
    // ligar os avisos é uma ação: aqui a conta de visitante pode nascer
    const usuario = await garantirUsuarioFirebase()
    if (!usuario?.uid) return { ok: false, motivo: 'erro' }

    const [app, { getMessaging, getToken }, registro] = await comLimite(Promise.all([
      obterAppFirebase(),
      import('firebase/messaging'),
      registrarServiceWorker(),
    ]))
    const token = await comLimite(getToken(getMessaging(app), { vapidKey: CHAVE_VAPID, serviceWorkerRegistration: registro }))
    if (!token) return { ok: false, motivo: 'sem-token' }

    const contexto = await obterContextoFirestore()
    if (!contexto) return { ok: false, motivo: 'erro' }
    const { doc, setDoc } = contexto.firestore
    await setDoc(doc(contexto.db, 'usuarios', usuario.uid, 'aparelhos', token), {
      token, // repetido no campo para a rotina achar e apagar um token recusado
      aparelho: descreverAparelho(),
      criadoEm: Date.now(),
    }, { merge: true })

    guardarTokenDoAparelho(token)
    return { ok: true }
  } catch (erro) {
    console.error('[Must Watch] Falha ao ligar os avisos no celular:', erro)
    return { ok: false, motivo: erro?.message === 'demorou demais' ? 'sem-token' : 'erro' }
  }
}

/*
 * Mostra um aviso de mentira AQUI, sem passar pelo Firebase. Serve para separar os dois
 * mundos quando "enviou mas não chegou":
 *   apareceu  → service worker e permissão do sistema estão bem; o problema é a entrega do FCM
 *   não apareceu → é o aparelho (no Android 13+, quase sempre a permissão do app no sistema)
 * → { ok, motivo }
 */
export async function testarAvisoLocal() {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return { ok: false, motivo: 'sem-suporte' }
  if (Notification.permission !== 'granted') return { ok: false, motivo: 'sem-permissao' }
  try {
    const registro = await comLimite(registrarServiceWorker(), 10_000)
    await registro.showNotification('Must Watch', {
      body: 'Teste: se você está vendo isto, os avisos funcionam neste aparelho.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'teste-must-watch',
      data: { link: '/ajustes?aba=avisos' },
    })
    return { ok: true }
  } catch (erro) {
    console.error('[Must Watch] Falha no aviso de teste:', erro)
    return { ok: false, motivo: 'erro' }
  }
}

/*
 * O que o service worker anotou do último push que CHEGOU neste aparelho (ver
 * public/firebase-messaging-sw.js). É o que responde a pergunta que nenhum relatório de
 * servidor responde: o aviso chegou no aparelho e o sistema escondeu, ou nem chegou?
 * → { quando, titulo, corpo, situacao, total } | null
 */
export async function ultimoPushRecebido() {
  if (typeof caches === 'undefined') return null
  try {
    const cache = await caches.open('mustwatch-avisos')
    const resposta = await cache.match('/__ultimo-push')
    return resposta ? await resposta.json() : null
  } catch { return null }
}

/* só o fim do token, que é o bastante para casar com a lista do painel do admin */
export const finalDoToken = (token = tokenDesteAparelho()) => (token ? `…${String(token).slice(-10)}` : '')

/*
 * Troca o token deste aparelho por um novo. Token morto (app reinstalado, dados limpos,
 * aparelho muito tempo sem abrir) é aceito pelo FCM e nunca entregue — e de fora não dá para
 * distinguir isso de "o Android escondeu". Renovar resolve sem precisar desligar e religar.
 * → { ok, motivo }
 */
export async function renovarRegistroPush() {
  if (!suportaAvisosPush()) return { ok: false, motivo: 'sem-suporte' }
  if (Notification.permission !== 'granted') return { ok: false, motivo: 'negada' }
  const antigo = tokenDesteAparelho()
  try {
    const [app, { getMessaging, deleteToken }] = await Promise.all([obterAppFirebase(), import('firebase/messaging')])
    await comLimite(deleteToken(getMessaging(app)), 10_000).catch(() => {})
    const contexto = await obterContextoFirestore()
    const usuario = await garantirUsuarioFirebase()
    if (antigo && contexto && usuario?.uid) {
      const { doc, deleteDoc } = contexto.firestore
      await deleteDoc(doc(contexto.db, 'usuarios', usuario.uid, 'aparelhos', antigo)).catch(() => {})
    }
    guardarTokenDoAparelho('')
  } catch (erro) {
    console.error('[Must Watch] Falha ao limpar o registro antigo:', erro)
  }
  return ligarAvisosPush()
}

/* Desliga só NESTE aparelho (os outros continuam recebendo) */
export async function desligarAvisosPush() {
  const token = tokenDesteAparelho()
  guardarTokenDoAparelho('')
  if (!token) return { ok: true }
  try {
    const [app, { getMessaging, deleteToken }] = await Promise.all([obterAppFirebase(), import('firebase/messaging')])
    await deleteToken(getMessaging(app)).catch(() => {})
    const contexto = await obterContextoFirestore()
    const usuario = await garantirUsuarioFirebase()
    if (contexto && usuario?.uid) {
      const { doc, deleteDoc } = contexto.firestore
      await deleteDoc(doc(contexto.db, 'usuarios', usuario.uid, 'aparelhos', token))
    }
    return { ok: true }
  } catch (erro) {
    console.error('[Must Watch] Falha ao desligar os avisos:', erro)
    return { ok: false }
  }
}

/*
 * Manda para o servidor a lista enxuta do que a pessoa acompanha — só isso é lido pela
 * rotina diária. Chamado quando ela liga os avisos e quando acompanha/pausa algo depois.
 * `ativo: false` (nenhum aparelho ligado) faz a rotina pular a conta sem apagar nada.
 */
export async function salvarInscricaoPush(uid, { series = [], pausadas = [], dubladores = [], tipos = {}, ativo = true } = {}) {
  if (!firebaseConfigurado || !uid) return
  const contexto = await obterContextoFirestore()
  if (!contexto) return
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'avisosPush', uid), {
    ativo,
    series: series.slice(0, 300),
    pausadas: pausadas.slice(0, 300),
    dubladores: dubladores.slice(0, 100),
    tipos,
    atualizadoEm: Date.now(),
  }, { merge: true }) // merge: os títulos saindo do streaming (salvarSaindoPush) ficam
}

/*
 * "Me avise quando abrir" (o Em breve de um especial agendado, components/especial/EmBreveEspecial.vue):
 * o endereço entra em avisosPush/{uid}.especiais e a rotina functions/avisosEspeciais.js avisa na
 * hora. Só esse campo muda (o resto da inscrição fica).
 */
export async function avisarQuandoAbrirEspecial(uid, slug) {
  if (!firebaseConfigurado || !uid || !slug) return
  const contexto = await obterContextoFirestore()
  if (!contexto) return
  const { doc, setDoc, arrayUnion } = contexto.firestore
  await setDoc(doc(contexto.db, 'avisosPush', uid), { especiais: arrayUnion(String(slug)) }, { merge: true })
}

/*
 * Os títulos das listas que saem do streaming nos próximos 30 dias (src/services/saindoPush.js):
 * a rotina diária avisa no último dia de cada um. Só o campo `saindo` muda.
 */
export async function salvarSaindoPush(uid, saindo = []) {
  if (!firebaseConfigurado || !uid) return
  const contexto = await obterContextoFirestore()
  if (!contexto) return
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'avisosPush', uid), { saindo: saindo.slice(0, 30), saindoEm: Date.now() }, { merge: true })
}
