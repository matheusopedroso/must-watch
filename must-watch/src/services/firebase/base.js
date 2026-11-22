/*
 * Firebase — base: configuração, autenticação (anônima e Google) e contexto do Firestore.
 *
 * O SDK é carregado sob demanda. O Auth usa persistência local para manter a
 * sessão entre acessos e permite transformar a conta anônima em uma conta
 * Google sem trocar o UID quando o vínculo é possível.
 */
import { modoTesteAtivo } from '../modoTeste.js'
import { envolverComContagem } from '../contadorFirestore.js'
import { motivoDaFalhaAppCheck } from '@/utils/appCheck'
import { ehProducao } from '@/utils/dominio'

const hostAtual = typeof window !== 'undefined' ? window.location.hostname : ''
// no ar (mustwatch.com.br ou o endereço antigo), o login do Google passa pelo próprio endereço
const authDomainDaPagina = ehProducao(hostAtual)
  ? hostAtual
  : import.meta.env.VITE_FIREBASE_AUTH_DOMAIN

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  // Em produção, o domínio do app também será o authDomain. Isso evita o
  // problema de armazenamento de terceiros em redirects no Chrome/Safari/Firefox mobile.
  authDomain: authDomainDaPagina,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

const camposObrigatorios = [
  firebaseConfig.apiKey,
  firebaseConfig.authDomain,
  firebaseConfig.projectId,
  firebaseConfig.appId,
]

export const firebaseConfigurado = camposObrigatorios.every(Boolean)

/*
 * App Check (reCAPTCHA Enterprise): prova que as chamadas vêm do app de verdade, e não
 * de um script usando contas anônimas para gastar a cota do OMDb e do Firestore.
 * Só liga com VITE_RECAPTCHA_SITE_KEY definida. Em desenvolvimento usa um token de
 * depuração FIXO (VITE_APPCHECK_DEBUG_TOKEN no .env.local, cadastrado uma vez em App Check →
 * Apps → Gerenciar tokens de depuração). Sem ele, cada navegador/aba anônima gera um token novo
 * que não está cadastrado — e todo acesso do `npm run dev` conta como "sem verificação".
 * Falha aqui nunca derruba o app.
 */
const CHAVE_RECAPTCHA = import.meta.env.VITE_RECAPTCHA_SITE_KEY

/*
 * Emulador do Firebase (`npm run emulador` + `npm run dev:emulador`, ver EMULADOR.md): com
 * VITE_USAR_EMULADOR=true, e SÓ no desenvolvimento, o login, o Firestore e o Storage apontam para a
 * sua máquina (portas em firebase.json → emulators). Os dados reais nem são tocados. No build é
 * sempre falso (import.meta.env.DEV), então um site publicado nunca aponta para o emulador.
 */
export const noEmulador = import.meta.env.DEV && import.meta.env.VITE_USAR_EMULADOR === 'true'
const HOST_EMULADOR = '127.0.0.1'

async function iniciarAppCheck(appFirebase) {
  // a trava vale ANTES de esperar o import: duas chamadas juntas iniciavam duas vezes e o
  // reCAPTCHA reclamava ("has already been rendered in this element", no Sentry)
  // no emulador o App Check não vale (e o token de depuração iria para o projeto real)
  if (noEmulador || !CHAVE_RECAPTCHA || typeof window === 'undefined' || window.__mwAppCheck || window.__mwAppCheckIniciando) return
  window.__mwAppCheckIniciando = true
  try {
    if (import.meta.env.DEV) self.FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true
    const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import('firebase/app-check')
    window.__mwAppCheck = initializeAppCheck(appFirebase, {
      provider: new ReCaptchaEnterpriseProvider(CHAVE_RECAPTCHA),
      isTokenAutoRefreshEnabled: true,
    })
    conferirTokenAppCheck(window.__mwAppCheck)
  } catch (erro) {
    console.warn('[Must Watch] App Check não iniciou:', erro?.message || erro)
  }
}

/*
 * Pede o token uma vez (o SDK guarda; não custa uma ida a mais) só para saber se a verificação
 * funciona. Se não, avisa a tela pelo evento `mw:app-check` (components/app/AvisoAppCheck.vue)
 * e deixa o motivo em window.__mwAppCheckFalha para quem montar depois. Sem bloquear nada.
 */
async function conferirTokenAppCheck(instancia) {
  try {
    const { getToken } = await import('firebase/app-check')
    await getToken(instancia)
  } catch (erro) {
    const motivo = motivoDaFalhaAppCheck(erro, { dev: import.meta.env.DEV })
    console.warn('[Must Watch] App Check sem token:', erro?.code || erro?.message || erro)
    if (!motivo) return
    window.__mwAppCheckFalha = motivo
    window.dispatchEvent(new CustomEvent('mw:app-check', { detail: motivo }))
  }
}

/*
 * Quando iniciar o App Check. Ele carrega o reCAPTCHA (~700 KB de JavaScript, ~1 s de
 * processamento num celular comum) — era o maior peso da vitrine no PageSpeed.
 *   quem está no beta (o "tem acesso" salvo, stores/conta.js) → junto com a conta, como sempre
 *   visitante → só quando ele AGE: entrar com o Google (entrarComGoogle) ou algo que cria a
 *                conta de visitante (garantirUsuarioFirebase). Quem só olha não baixa o reCAPTCHA.
 * Hoje o App Check está em "Monitorando" (Firestore, Storage, Auth): leitura sem token não é
 * recusada. ANTES de passar qualquer API para "Aplicado", mude isto (o visitante lê sem token).
 */
const temAcessoSalvo = () => {
  try { return localStorage.getItem('mustwatch:acesso') === '1' } catch { return false }
}
const agendarAppCheck = (appFirebase) => (temAcessoSalvo() ? iniciarAppCheck(appFirebase) : Promise.resolve())

/*
 * Há uma sessão do Firebase guardada neste aparelho? (a conta do login, Google ou visitante,
 * fica no localStorage em "firebase:authUser:…"; as marcas do app cobrem o resto). Sem nenhuma,
 * a abertura nem carrega o Firebase Auth: quem só olha a vitrine ou uma página aberta lê o
 * Firestore sem conta, e o Auth (~50 KB) sobe na primeira ação que precisa de conta.
 */
function temSessaoSalva() {
  try {
    if (localStorage.getItem('mustwatch:acesso') === '1' || haviaSessaoGoogle()) return true
    if (sessionStorage.getItem(MARCA_REDIRECT) === '1') return true
    for (let i = 0; i < localStorage.length; i++) {
      if (String(localStorage.key(i)).startsWith('firebase:authUser:')) return true
    }
    return false
  } catch {
    return true // sem acesso ao armazenamento: não dá para saber, então restaura como antes
  }
}
// o "auth" de quem não tem sessão: os serviços só olham auth.currentUser
const SEM_SESSAO = Object.freeze({ currentUser: null })

let app = null
let auth = null
let db = null
let authInicializando = null
let firestoreInicializando = null
let authEstadoInicialPromise = null
let redirectGooglePromise = null
let authApi = null
let signInAnonymouslyFn = null
// Erro que aconteceu ao voltar do Google (login por redirect). Guardado para a
// tela de Ajustes mostrar o motivo, em vez de o login "sumir" em silêncio.
let erroLoginGoogle = null

export function consumirErroLoginGoogle() {
  const erro = erroLoginGoogle
  erroLoginGoogle = null
  return erro
}

async function carregarAuthApi() {
  if (authApi) return authApi
  authApi = await import('firebase/auth')
  return authApi
}

/* o app do Firebase (sem Auth nem App Check): o que o Firestore precisa para ler */
let appInicializando = null
function prepararApp() {
  if (app) return Promise.resolve(app)
  appInicializando ||= import('firebase/app').then(({ initializeApp, getApps }) => {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
    return app
  })
  return appInicializando
}

async function prepararAuth() {
  if (!firebaseConfigurado) return null
  if (auth) return { auth, signInAnonymously: signInAnonymouslyFn }
  if (authInicializando) return authInicializando

  authInicializando = (async () => {
    const [, firebaseAuth] = await Promise.all([prepararApp(), carregarAuthApi()])
    await agendarAppCheck(app)

    // A persistência é definida na criação do Auth, e não depois com
    // setPersistence(). Trocar a persistência depois de iniciado (a cada
    // abertura do app) interfere no retorno do login por redirect no celular.
    // O localStorage vem primeiro para aproveitar a sessão que já existe.
    // Sem o popupRedirectResolver aqui: com ele, TODA abertura baixava o iframe do login
    // (/__/auth/iframe.js, ~93 KB, o maior atraso da página no PageSpeed), até para quem só olha.
    // Ele vai só nas chamadas de popup/redirect (entrarComGoogle) e na volta de um redirect.
    try {
      auth = firebaseAuth.initializeAuth(app, {
        persistence: [firebaseAuth.browserLocalPersistence, firebaseAuth.indexedDBLocalPersistence],
      })
    } catch {
      // Já inicializado (ex.: recarga do Vite em desenvolvimento)
      auth = firebaseAuth.getAuth(app)
    }
    // emulador: antes de qualquer login (ligar duas vezes, numa recarga do Vite, só é ignorado)
    if (noEmulador && !auth.emulatorConfig) firebaseAuth.connectAuthEmulator(auth, `http://${HOST_EMULADOR}:9099`, { disableWarnings: true })
    signInAnonymouslyFn = firebaseAuth.signInAnonymously

    return { auth, signInAnonymously: signInAnonymouslyFn }
  })()

  try {
    return await authInicializando
  } catch (erro) {
    authInicializando = null
    throw erro
  }
}

async function aguardarEstadoInicialAuth() {
  if (!auth) return null
  if (authEstadoInicialPromise) return authEstadoInicialPromise

  // authStateReady(): só resolve depois que a sessão salva (localStorage/IndexedDB)
  // foi restaurada — mais confiável que o primeiro onAuthStateChanged numa recarga forçada
  authEstadoInicialPromise = (typeof auth.authStateReady === 'function'
    ? auth.authStateReady()
    : new Promise((resolve) => {
      carregarAuthApi().then(({ onAuthStateChanged }) => {
        const parar = onAuthStateChanged(auth, () => { parar(); resolve() })
      })
    })
  ).then(() => auth.currentUser || null)

  return authEstadoInicialPromise
}

/*
 * Marca de "havia uma conta Google neste aparelho". Se a sessão não voltar na
 * abertura (ex.: recarga forçada com o armazenamento ocupado por outra aba),
 * esperamos um pouco antes de cair na conta anônima — que trocaria o UID e
 * pareceria um logout.
 */
const MARCA_GOOGLE = 'mustwatch:sessao-google'
function lembrarSessaoGoogle(usuario) {
  try {
    if (usuario && !usuario.isAnonymous) localStorage.setItem(MARCA_GOOGLE, usuario.uid)
  } catch { /* sem localStorage */ }
}
export function haviaSessaoGoogle() {
  try { return Boolean(localStorage.getItem(MARCA_GOOGLE)) } catch { return false }
}
function esquecerSessaoGoogle() {
  try { localStorage.removeItem(MARCA_GOOGLE) } catch { /* sem localStorage */ }
}
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

/*
 * Login por redirect em andamento (app instalado, ou popup bloqueado): marcado nesta aba antes de
 * ir para o Google. Só com a marca a abertura processa a volta — e só então carrega o iframe
 * do login. Sem ela (o normal), nada de getRedirectResult.
 */
const MARCA_REDIRECT = 'mustwatch:google-redirect'
function marcarRedirect() {
  try { sessionStorage.setItem(MARCA_REDIRECT, '1') } catch { /* sem sessionStorage */ }
}
function redirectPendente() {
  try {
    const havia = sessionStorage.getItem(MARCA_REDIRECT) === '1'
    sessionStorage.removeItem(MARCA_REDIRECT)
    return havia
  } catch { return false }
}

async function processarResultadoGoogleRedirect() {
  if (!auth) return null
  if (redirectGooglePromise) return redirectGooglePromise
  if (!redirectPendente()) return auth.currentUser || null

  redirectGooglePromise = (async () => {
    const { getRedirectResult, GoogleAuthProvider, signInWithCredential, browserPopupRedirectResolver } = await carregarAuthApi()

    try {
      const resultado = await getRedirectResult(auth, browserPopupRedirectResolver)
      return resultado?.user || auth.currentUser || null
    } catch (erro) {
      // Quando o usuário tentou vincular uma conta anônima a uma conta Google
      // que já existe em outro UID, o Firebase devolve a credencial na falha.
      // Nesse cenário entramos na conta Google existente; o histórico local
      // será mesclado pelo store do histórico depois da troca de UID.
      if (erro?.code === 'auth/credential-already-in-use') {
        try {
          const credencial = GoogleAuthProvider.credentialFromError(erro)
          if (credencial) {
            const resultado = await signInWithCredential(auth, credencial)
            return resultado.user
          }
        } catch (erroCredencial) {
          erroLoginGoogle = erroCredencial
          console.error('[Must Watch] Falha ao entrar na conta Google existente:', erroCredencial)
          return auth.currentUser || null
        }
      }
      // Antes o erro era lançado e interrompia toda a inicialização: o app
      // seguia como visitante sem dizer por quê. Agora o motivo fica guardado.
      erroLoginGoogle = erro
      console.error('[Must Watch] Falha no retorno do login Google:', erro)
      return auth.currentUser || null
    }
  })()

  try {
    return await redirectGooglePromise
  } finally {
    // A operação do redirect só precisa ser processada uma vez por carregamento.
    redirectGooglePromise = null
  }
}

/*
 * Duas portas de entrada, e a diferença importa:
 *
 *   restaurarSessaoFirebase()   devolve quem JÁ está conectado (Google, ou um visitante
 *                               criado numa visita anterior) — ou null. NUNCA cria conta.
 *   garantirUsuarioFirebase()   usa a sessão que existe e, se não houver nenhuma, cria o
 *                               visitante anônimo.
 *
 * Quem só abriu o app para olhar não vira usuário: os dados ficam no aparelho
 * (localStorage) e nenhuma leitura de conta acontece. A conta de visitante nasce na
 * primeira AÇÃO que precisa guardar algo (marcar visto, salvar numa lista, avaliar,
 * mudar um ajuste, conectar o Trakt, enviar imagem). Antes, toda visita criava uma conta
 * anônima + 4 leituras vazias no Firestore.
 */
let restauracaoAuth = null
/* completo: restaura mesmo sem sessão salva (quem vai agir: a sessão pode estar só no IndexedDB) */
export function restaurarSessaoFirebase({ completo = false } = {}) {
  if (!firebaseConfigurado) return Promise.resolve(null)
  if (!auth && !completo && !temSessaoSalva()) return Promise.resolve(null)
  if (!restauracaoAuth) {
    restauracaoAuth = (async () => {
      await prepararAuth()
      await processarResultadoGoogleRedirect()
      await aguardarEstadoInicialAuth()

      // havia conta Google aqui e a sessão ainda não voltou: espera um pouco mais
      for (let i = 0; i < 6 && !auth.currentUser && haviaSessaoGoogle(); i++) await esperar(250)

      if (!auth.currentUser && haviaSessaoGoogle()) {
        console.warn('[Must Watch] A sessão Google não foi restaurada.')
        esquecerSessaoGoogle()
      }
      lembrarSessaoGoogle(auth.currentUser)
      return auth.currentUser
    })().finally(() => { restauracaoAuth = null })
  }
  return restauracaoAuth.then(() => auth?.currentUser || null)
}

// uma criação só, mesmo com várias ações ao mesmo tempo (evita duas contas anônimas)
let criacaoVisitante = null
export function garantirUsuarioFirebase() {
  if (!firebaseConfigurado) return Promise.resolve(null)
  if (!criacaoVisitante) {
    criacaoVisitante = (async () => {
      const atual = await restaurarSessaoFirebase({ completo: true })
      if (atual) return atual
      await iniciarAppCheck(app) // a 1ª ação do visitante: o App Check já entra
      await signInAnonymouslyFn(auth)
      lembrarSessaoGoogle(auth.currentUser)
      return auth.currentUser
    })().finally(() => { criacaoVisitante = null })
  }
  return criacaoVisitante.then(() => auth?.currentUser || null)
}

// nome antigo, mantido para o main.js e o barril: restaura, não cria
export const inicializarAutenticacao = restaurarSessaoFirebase

async function prepararFirestore() {
  if (!firebaseConfigurado) return null
  if (db) return db
  if (firestoreInicializando) return firestoreInicializando

  firestoreInicializando = (async () => {
    // só restaura a sessão: leitura pública (pessoas, dublagens, índices, Pluto) não
    // precisa de login. Gravação em usuarios/{uid} chama garantirUsuarioFirebase() antes.
    const [{ getFirestore, connectFirestoreEmulator }] = await Promise.all([
      import('firebase/firestore/lite'),
      prepararApp(),
      restaurarSessaoFirebase(),
    ])
    if (!app) return null
    db = getFirestore(app)
    if (noEmulador) {
      try { connectFirestoreEmulator(db, HOST_EMULADOR, 8080) } catch { /* já ligado (recarga do Vite) */ }
    }
    return db
  })()

  try {
    return await firestoreInicializando
  } catch (erro) {
    firestoreInicializando = null
    throw erro
  }
}

// modo de teste (admin, por aparelho): leituras com cópia no aparelho (firestoreTeste.js)
let firestoreDeTeste = null

let firestoreContado = null
export async function obterContextoFirestore() {
  const [banco, firestore] = await Promise.all([
    prepararFirestore(),
    import('firebase/firestore/lite'),
  ])

  if (!banco) return null
  // sem sessão (visitante que só olha): leitura pública, sem Auth carregado
  const contaAtual = auth || SEM_SESSAO
  // toda leitura e gravação conta no uso do dia deste navegador (services/contadorFirestore.js)
  if (!firestoreContado) firestoreContado = envolverComContagem(firestore)
  if (modoTesteAtivo()) {
    if (!firestoreDeTeste) {
      const { envolverFirestore } = await import('./firestoreTeste.js')
      // o modo de teste por cima: o que vem da cópia do aparelho não conta (não foi ao banco)
      firestoreDeTeste = envolverFirestore(firestoreContado, banco)
    }
    return { db: banco, auth: contaAtual, firestore: firestoreDeTeste }
  }
  return { db: banco, auth: contaAtual, firestore: firestoreContado }
}

/* o app do Firebase já criado (para quem precisa de outro SDK, como o FCM) */
export async function obterAppFirebase() {
  if (!firebaseConfigurado) return null
  await prepararAuth()
  return app
}

/* Storage: carregado só quando alguém envia uma imagem (não pesa no app) */
let storage = null
export async function obterContextoStorage() {
  const [estado, api] = await Promise.all([garantirUsuarioFirebase(), import('firebase/storage')])
  if (!estado || !app || !auth) return null
  if (!storage) {
    storage = api.getStorage(app)
    if (noEmulador) api.connectStorageEmulator(storage, HOST_EMULADOR, 9199)
  }
  return { storage, auth, api }
}

export const idDocumento = (chave) => encodeURIComponent(String(chave))

/* quem já está conectado (ou null). Para uma ação que precisa de conta, use
   garantirUsuarioFirebase(). */
export async function obterUsuarioFirebase() {
  return restaurarSessaoFirebase()
}

export async function atualizarTokenFirebase(forcar = false) {
  const usuario = await inicializarAutenticacao()
  if (!usuario) return null
  const resultado = await usuario.getIdTokenResult(Boolean(forcar))
  return resultado
}

export async function obterEstadoContaFirebase(forcarToken = false) {
  const usuario = await inicializarAutenticacao()
  if (!usuario) return null
  // Quando uma conta anônima é vinculada ao Google, o Firebase pode deixar
  // nome/e-mail/foto vazios no usuário e preenchidos só em providerData.
  // Antes o app olhava só o topo e continuava mostrando "Visitante".
  let google = usuario.providerData?.find((p) => p?.providerId === 'google.com') || null

  // Perfil incompleto (comum logo depois de vincular a conta): pede ao
  // Firebase a versão atualizada do usuário, com os dados do Google.
  if (google && !(google.displayName && google.email && google.photoURL)) {
    try {
      await usuario.reload()
      google = usuario.providerData?.find((p) => p?.providerId === 'google.com') || google
    } catch {
      // sem rede: usa o que já tem
    }
  }

  // A foto do Google vem pequena (96px); pede uma versão maior e mais nítida
  const fotoOriginal = usuario.photoURL || google?.photoURL || ''
  const foto = fotoOriginal.replace(/=s\d+(-c)?$/, '=s192-c')

  // O papel de administrador vem de uma Custom Claim do Firebase Authentication.
  // A claim é definida exclusivamente pelo Firebase Admin SDK em ambiente seguro;
  // o cliente apenas lê o token e nunca consegue promover a própria conta.
  // `testador` vem do resgate de um código de convite no beta fechado (Cloud Function resgatarConvite).
  // `plano` segue o mesmo caminho: claim escrita só pelo Admin SDK (ver utils/planos.js).
  let admin = false
  let editor = false
  let testador = false
  let emailVerificado = false
  let plano = ''
  try {
    const token = await usuario.getIdTokenResult(Boolean(forcarToken))
    admin = token?.claims?.admin === true
    editor = token?.claims?.editor === true // sobe dublagens pela página da obra (functions/editores.js)
    testador = token?.claims?.testador === true
    emailVerificado = token?.claims?.email_verified === true // conta Google (o mesmo critério das regras)
    plano = typeof token?.claims?.plano === 'string' ? token.claims.plano : ''
  } catch {
    // Sem conseguir ler o token, a conta segue como usuário comum (e no plano grátis).
  }

  return {
    uid: usuario.uid,
    anonimo: Boolean(usuario.isAnonymous) && !google,
    google: Boolean(google),
    nome: usuario.displayName || google?.displayName || '',
    email: usuario.email || google?.email || '',
    foto,
    provedor: google?.providerId || usuario.providerData?.[0]?.providerId || '',
    admin,
    editor,
    testador,
    plano,
    // tem conta (organizar o que assiste): Google, admin ou o convite do beta fechado — o mesmo
    // critério de temAcesso() no firestore.rules e em functions/acesso.js. A dublagem é aberta a todos
    acesso: admin || testador || emailVerificado || Boolean(google),
    appInstalado: abertoComoAppInstalado(),
  }
}

/*
  App instalado na tela inicial (PWA). Nesse modo, a janela do Google abre
  num navegador separado e não consegue devolver o resultado para o app,
  então ali o login precisa ser por redirect.
*/
function abertoComoAppInstalado() {
  if (typeof window === 'undefined') return false
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone)
}

export async function entrarComGoogle() {
  if (!firebaseConfigurado) throw new Error('Firebase não está configurado.')

  await prepararAuth()
  await iniciarAppCheck(app) // vai entrar: o App Check já entra (o visitante o tinha adiado)
  await aguardarEstadoInicialAuth()
  const {
    GoogleAuthProvider,
    linkWithPopup,
    linkWithRedirect,
    signInWithPopup,
    signInWithRedirect,
    signInWithCredential,
    browserPopupRedirectResolver: resolver,
  } = await carregarAuthApi()

  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const usuarioAtual = auth.currentUser
  const eAnonimo = Boolean(usuarioAtual?.isAnonymous)
  // Navegador (celular ou computador): janela do Google (popup). É o fluxo
  // mais confiável: o resultado volta direto para esta página, sem depender
  // de o navegador preservar o estado durante um redirect.
  // App instalado: redirect (o popup não consegue voltar para o app).
  if (abertoComoAppInstalado()) {
    // No fluxo de redirect, linkWithRedirect já inicia a navegação para o
    // Google quando a sessão atual é anônima. Não devemos chamar
    // signInWithRedirect logo depois, pois isso iniciaria um segundo redirect
    // e pode fazer o retorno ao app perder o resultado do primeiro fluxo.
    marcarRedirect()
    if (eAnonimo) {
      await linkWithRedirect(usuarioAtual, provider, resolver)
    } else {
      await signInWithRedirect(auth, provider, resolver)
    }
    return { redirecionando: true, usuario: null }
  }

  try {
    const resultado = eAnonimo
      ? await linkWithPopup(usuarioAtual, provider, resolver)
      : await signInWithPopup(auth, provider, resolver)
    lembrarSessaoGoogle(resultado.user)
    return { redirecionando: false, usuario: resultado.user }
  } catch (erro) {
    if (erro?.code === 'auth/credential-already-in-use') {
      const credencial = GoogleAuthProvider.credentialFromError(erro)
      if (credencial) {
        const resultado = await signInWithCredential(auth, credencial)
        lembrarSessaoGoogle(resultado.user)
        return { redirecionando: false, usuario: resultado.user, contaExistente: true }
      }
    }

    if (erro?.code === 'auth/popup-blocked' || erro?.code === 'auth/cancelled-popup-request') {
      marcarRedirect()
      if (eAnonimo) await linkWithRedirect(usuarioAtual, provider, resolver)
      else await signInWithRedirect(auth, provider, resolver)
      return { redirecionando: true, usuario: null }
    }

    throw erro
  }
}

export async function sairDaContaGoogle() {
  await prepararAuth()
  const { signOut } = await carregarAuthApi()
  esquecerSessaoGoogle() // saída de verdade: não esperar a sessão voltar
  await signOut(auth)
  // Sem recriar visitante aqui: o app volta ao estado de quem só está olhando.
  // A conta anônima nasce de novo na próxima ação que precisar guardar algo.
  authEstadoInicialPromise = null
  await aguardarEstadoInicialAuth().catch(() => null)
  return auth.currentUser
}

/*
 * Chama uma Cloud Function onCall (região southamerica-east1) com o token da sessão.
 * Via fetch, sem carregar o SDK de Functions. Erros da função viram Error com a
 * mensagem dela (ex.: "Este código expirou.").
 */
/*
 * Em produção, as funções publicadas. No `npm run dev`, VITE_FUNCTIONS_URL aponta para outro
 * lugar — o emulador local, por exemplo:
 *   firebase emulators:start --only functions
 *   VITE_FUNCTIONS_URL=http://127.0.0.1:5001/filmtoday-1276/southamerica-east1
 *
 * O `import.meta.env.DEV` não é detalhe: sem ele, esquecer a variável ligada na hora do
 * `npm run deploy` publicava um site apontando para o 127.0.0.1 da sua máquina — quebrado
 * para todo mundo, e sem nenhum aviso. No build a condição é falsa e some do pacote.
 */
const FUNCTIONS_BASE_URL = (import.meta.env.DEV && import.meta.env.VITE_FUNCTIONS_URL)
  || 'https://southamerica-east1-filmtoday-1276.cloudfunctions.net'

export async function chamarFuncaoFirebase(nome, dados = {}) {
  const usuario = await garantirUsuarioFirebase()
  if (!usuario) throw new Error('Sem sessão no Firebase')
  const token = await usuario.getIdToken()
  const resposta = await fetch(`${FUNCTIONS_BASE_URL}/${nome}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ data: dados }),
  })
  const corpo = await resposta.json().catch(() => null)
  if (!resposta.ok || corpo?.error) {
    const erro = new Error(corpo?.error?.message || `Falha ao chamar ${nome} (${resposta.status})`)
    erro.code = corpo?.error?.status || null
    erro.details = corpo?.error?.details ?? null // HttpsError(código, mensagem, details) do servidor
    throw erro
  }
  return corpo?.result ?? {}
}

