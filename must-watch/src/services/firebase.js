import { idLocalDe } from '@/utils/pessoaLocal'
import { limparTemporadas } from '@/utils/temporadas'
/*
 * Firebase — identidade persistente + sincronização da conta do Must Watch.
 *
 * O SDK continua sendo carregado sob demanda. O Auth usa persistência local
 * para manter a sessão entre acessos e permite transformar a conta anônima
 * em uma conta Google sem trocar o UID quando o vínculo é possível.
 */
const hostAtual = typeof window !== 'undefined' ? window.location.hostname : ''
const authDomainDaPagina = hostAtual === 'mustwatch-app.web.app'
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

// Estado remoto conhecido das listas por conta. O carregamento inicial preenche
// este cache; gravações posteriores usam-no para enviar apenas documentos
// alterados/excluídos, evitando uma nova leitura da coleção a cada alteração.
const cacheListasFirebase = new Map()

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

async function prepararAuth() {
  if (!firebaseConfigurado) return null
  if (auth) return { auth, signInAnonymously: signInAnonymouslyFn }
  if (authInicializando) return authInicializando

  authInicializando = (async () => {
    const [{ initializeApp, getApps }, firebaseAuth] = await Promise.all([
      import('firebase/app'),
      carregarAuthApi(),
    ])

    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)

    // A persistência é definida na criação do Auth, e não depois com
    // setPersistence(). Trocar a persistência depois de iniciado (a cada
    // abertura do app) interfere no retorno do login por redirect no celular.
    // O localStorage vem primeiro para aproveitar a sessão que já existe.
    try {
      auth = firebaseAuth.initializeAuth(app, {
        persistence: [firebaseAuth.browserLocalPersistence, firebaseAuth.indexedDBLocalPersistence],
        popupRedirectResolver: firebaseAuth.browserPopupRedirectResolver,
      })
    } catch {
      // Já inicializado (ex.: recarga do Vite em desenvolvimento)
      auth = firebaseAuth.getAuth(app)
    }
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

  const { onAuthStateChanged } = await carregarAuthApi()
  authEstadoInicialPromise = new Promise((resolve) => {
    const parar = onAuthStateChanged(auth, (usuario) => {
      parar()
      resolve(usuario || null)
    })
  })

  return authEstadoInicialPromise
}

async function processarResultadoGoogleRedirect() {
  if (!auth) return null
  if (redirectGooglePromise) return redirectGooglePromise

  redirectGooglePromise = (async () => {
    const { getRedirectResult, GoogleAuthProvider, signInWithCredential } = await carregarAuthApi()

    try {
      const resultado = await getRedirectResult(auth)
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

export async function inicializarAutenticacao() {
  if (!firebaseConfigurado) return null

  await prepararAuth()
  await processarResultadoGoogleRedirect()
  await aguardarEstadoInicialAuth()

  if (!auth.currentUser) {
    await signInAnonymouslyFn(auth)
  }

  return auth.currentUser
}

async function prepararFirestore() {
  if (!firebaseConfigurado) return null
  if (db) return db
  if (firestoreInicializando) return firestoreInicializando

  firestoreInicializando = (async () => {
    const [{ getFirestore }, estado] = await Promise.all([
      import('firebase/firestore/lite'),
      inicializarAutenticacao(),
    ])
    if (!estado || !app) return null
    db = getFirestore(app)
    return db
  })()

  try {
    return await firestoreInicializando
  } catch (erro) {
    firestoreInicializando = null
    throw erro
  }
}

async function obterContextoFirestore() {
  const [banco, firestore] = await Promise.all([
    prepararFirestore(),
    import('firebase/firestore/lite'),
  ])

  if (!banco || !auth) return null
  return { db: banco, auth, firestore }
}

const idDocumento = (chave) => encodeURIComponent(String(chave))

export async function obterUsuarioFirebase() {
  return inicializarAutenticacao()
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
  let admin = false
  try {
    const token = await usuario.getIdTokenResult(Boolean(forcarToken))
    admin = token?.claims?.admin === true
  } catch {
    // Sem conseguir ler o token, a conta segue como usuário comum.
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
  await aguardarEstadoInicialAuth()
  const {
    GoogleAuthProvider,
    linkWithPopup,
    linkWithRedirect,
    signInWithPopup,
    signInWithRedirect,
    signInWithCredential,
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
    if (eAnonimo) {
      await linkWithRedirect(usuarioAtual, provider)
    } else {
      await signInWithRedirect(auth, provider)
    }
    return { redirecionando: true, usuario: null }
  }

  try {
    const resultado = eAnonimo
      ? await linkWithPopup(usuarioAtual, provider)
      : await signInWithPopup(auth, provider)
    return { redirecionando: false, usuario: resultado.user }
  } catch (erro) {
    if (erro?.code === 'auth/credential-already-in-use') {
      const credencial = GoogleAuthProvider.credentialFromError(erro)
      if (credencial) {
        const resultado = await signInWithCredential(auth, credencial)
        return { redirecionando: false, usuario: resultado.user, contaExistente: true }
      }
    }

    if (erro?.code === 'auth/popup-blocked' || erro?.code === 'auth/cancelled-popup-request') {
      if (eAnonimo) await linkWithRedirect(usuarioAtual, provider)
      else await signInWithRedirect(auth, provider)
      return { redirecionando: true, usuario: null }
    }

    throw erro
  }
}

export async function sairDaContaGoogle() {
  await prepararAuth()
  const { signOut } = await carregarAuthApi()
  await signOut(auth)
  // O app continua exigindo identidade para o Firestore; após sair,
  // criamos uma conta anônima novamente.
  authEstadoInicialPromise = null
  await aguardarEstadoInicialAuth().catch(() => null)
  if (!auth.currentUser) await signInAnonymouslyFn(auth)
  return auth.currentUser
}

export async function carregarDadosFirebase(uid) {
  if (!firebaseConfigurado || !uid) {
    return { historico: [], episodiosVistos: {} }
  }

  const contexto = await obterContextoFirestore()
  if (!contexto) return { historico: [], episodiosVistos: {} }

  const { collection, getDocs } = contexto.firestore
  const caminhoUsuario = (colecao) => collection(contexto.db, 'usuarios', uid, colecao)

  const [historicoSnap, episodiosSnap] = await Promise.all([
    getDocs(caminhoUsuario('historico')),
    getDocs(caminhoUsuario('episodiosVistos')),
  ])

  const historico = historicoSnap.docs.map((item) => item.data())
  const episodiosVistos = {}

  episodiosSnap.docs.forEach((item) => {
    const dados = item.data()
    if (dados.chave && dados.quando) {
      episodiosVistos[dados.chave] = Number(dados.quando)
    }
  })

  return { historico, episodiosVistos }
}


export async function carregarListasFirebase(uid) {
  if (!firebaseConfigurado || !uid) {
    return { existe: false, queroVer: [], listas: [] }
  }

  const contexto = await obterContextoFirestore()
  if (!contexto) return { existe: false, queroVer: [], listas: [] }

  const { collection, getDocs } = contexto.firestore
  const snapshot = await getDocs(collection(contexto.db, 'usuarios', uid, 'listas'))
  const remotoPorId = new Map(snapshot.docs.map((item) => [item.id, item.data() || {}]))
  cacheListasFirebase.set(uid, remotoPorId)
  if (snapshot.empty) return { existe: false, queroVer: [], listas: [] }

  let queroVer = []
  const listas = []

  snapshot.docs.forEach((item) => {
    const dados = item.data() || {}
    if (dados.tipo === 'quero-ver' || item.id === idDocumento('quero-ver')) {
      queroVer = Array.isArray(dados.itens) ? dados.itens : []
      return
    }
    if (dados.id) {
      listas.push({
        id: String(dados.id),
        nome: String(dados.nome || ''),
        criada: Number(dados.criada || Date.now()),
        itens: Array.isArray(dados.itens) ? dados.itens : [],
      })
    }
  })

  listas.sort((a, b) => Number(b.criada || 0) - Number(a.criada || 0))
  return { existe: true, queroVer, listas }
}

const iguaisDadosFirebase = (a, b) => {
  if (!a || !b) return a === b
  const normalizar = (valor) => {
    const copia = { ...valor }
    delete copia.atualizadoEm
    return copia
  }
  return JSON.stringify(normalizar(a)) === JSON.stringify(normalizar(b))
}

export async function salvarListasFirebase(uid, queroVer, listas) {
  if (!firebaseConfigurado || !uid) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { collection, doc, writeBatch } = contexto.firestore
  const colecao = collection(contexto.db, 'usuarios', uid, 'listas')
  const atual = cacheListasFirebase.get(uid) || new Map()
  const desejados = new Map()

  desejados.set(idDocumento('quero-ver'), {
    tipo: 'quero-ver',
    id: 'quero-ver',
    nome: 'Quero ver',
    itens: Array.isArray(queroVer) ? queroVer : [],
  })

  for (const lista of Array.isArray(listas) ? listas : []) {
    if (!lista?.id) continue
    desejados.set(idDocumento(lista.id), {
      tipo: 'lista',
      id: String(lista.id),
      nome: String(lista.nome || ''),
      criada: Number(lista.criada || Date.now()),
      itens: Array.isArray(lista.itens) ? lista.itens : [],
    })
  }

  const alterados = []
  const removidos = []
  atual.forEach((dados, id) => {
    if (!desejados.has(id)) removidos.push(id)
  })
  desejados.forEach((dados, id) => {
    if (!iguaisDadosFirebase(atual.get(id), dados)) alterados.push([id, dados])
  })

  if (!alterados.length && !removidos.length) return

  const batch = writeBatch(contexto.db)
  removidos.forEach((id) => batch.delete(doc(colecao, id)))
  alterados.forEach(([id, dados]) => batch.set(doc(colecao, id), { ...dados, atualizadoEm: Date.now() }))
  await batch.commit()

  const novoCache = new Map(desejados)
  cacheListasFirebase.set(uid, novoCache)
}

export async function carregarConfigFirebase(uid) {
  if (!firebaseConfigurado || !uid) return null

  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, getDoc } = contexto.firestore
  const referencia = doc(contexto.db, 'usuarios', uid, 'configuracoes', 'preferencias')
  const snapshot = await getDoc(referencia)
  return snapshot.exists() ? snapshot.data() : null
}

export async function salvarConfigFirebase(uid, config) {
  if (!firebaseConfigurado || !uid || !config) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'usuarios', uid, 'configuracoes', 'preferencias'),
    {
      agenda: Array.isArray(config.agenda) ? config.agenda : [],
      filtros: config.filtros && typeof config.filtros === 'object' ? config.filtros : {},
      atualizadoEm: Date.now(),
    },
  )
}

export async function salvarHistoricoFirebase(uid, item) {
  if (!firebaseConfigurado || !uid || !item?.chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'usuarios', uid, 'historico', idDocumento(item.chave)),
    {
      ...item,
      adicionado: Number(item.adicionado || Date.now()),
      atualizadoEm: Number(item.atualizadoEm || Date.now()),
    },
    { merge: true },
  )
}

export async function removerHistoricoFirebase(uid, chave) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, deleteDoc } = contexto.firestore
  await deleteDoc(doc(contexto.db, 'usuarios', uid, 'historico', idDocumento(chave)))
}

export async function salvarEpisodioFirebase(uid, chave, quando) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'usuarios', uid, 'episodiosVistos', idDocumento(chave)),
    {
      chave,
      quando: Number(quando || Date.now()),
      atualizadoEm: Date.now(),
    },
    { merge: true },
  )
}

export async function removerEpisodioFirebase(uid, chave) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, deleteDoc } = contexto.firestore
  await deleteDoc(doc(contexto.db, 'usuarios', uid, 'episodiosVistos', idDocumento(chave)))
}

export async function limparColecaoFirebase(uid, colecao) {
  if (!firebaseConfigurado || !uid) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { collection, deleteDoc, getDocs } = contexto.firestore
  const snapshot = await getDocs(collection(contexto.db, 'usuarios', uid, colecao))
  await Promise.all(snapshot.docs.map((item) => deleteDoc(item.ref)))
}


const cacheAvaliacoesFirebase = new Map()
const TTL_AVALIACOES_PUBLICAS = 10 * 60 * 1000

export async function carregarAvaliacoesPublicas(chave, opcoes = {}) {
  if (!firebaseConfigurado || !chave) return []

  const chaveCache = String(chave)
  const agora = Date.now()
  const cached = cacheAvaliacoesFirebase.get(chaveCache)
  if (!opcoes.forcar && cached && agora - cached.quando < TTL_AVALIACOES_PUBLICAS) {
    return cached.itens.map((item) => ({ ...item }))
  }

  const contexto = await obterContextoFirestore()
  if (!contexto) return cached?.itens?.map((item) => ({ ...item })) || []

  const { collection, getDocs, limit, orderBy, query } = contexto.firestore
  const referencia = collection(contexto.db, 'avaliacoesPublicas', chaveCache, 'itens')
  const consulta = query(referencia, orderBy('atualizadoEm', 'desc'), limit(50))
  const snapshot = await getDocs(consulta)
  const itens = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
  cacheAvaliacoesFirebase.set(chaveCache, { quando: agora, itens })
  return itens.map((item) => ({ ...item }))
}

export function invalidarCacheAvaliacoesPublicas(chave) {
  if (!chave) return
  cacheAvaliacoesFirebase.delete(String(chave))
}

export async function salvarAvaliacaoPublicaFirebase(uid, chave, avaliacao, perfil = {}) {
  if (!firebaseConfigurado || !uid || !chave || !avaliacao) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc } = contexto.firestore
  const nota = Number(avaliacao.nota)
  if (!Number.isInteger(nota) || nota < 0 || nota > 10) return

  const tags = Array.isArray(avaliacao.tags)
    ? [...new Set(avaliacao.tags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 20)
    : []
  const descricao = typeof avaliacao.descricao === 'string' ? avaliacao.descricao.trim().slice(0, 2000) : ''
  const spoiler = Boolean(avaliacao.spoiler)
  const oculto = Boolean(avaliacao.oculto)

  await setDoc(
    doc(contexto.db, 'avaliacoesPublicas', String(chave), 'itens', uid),
    {
      userId: uid,
      chave: String(chave),
      nota,
      tags,
      descricao,
      spoiler,
      oculto,
      nome: String(perfil.nome || 'Visitante').trim().slice(0, 120) || 'Visitante',
      foto: String(perfil.foto || '').trim().slice(0, 500),
      atualizadoEm: Date.now(),
    },
    { merge: true },
  )
  invalidarCacheAvaliacoesPublicas(chave)
}

export async function removerAvaliacaoPublicaFirebase(uid, chave) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { deleteDoc, doc } = contexto.firestore
  await deleteDoc(doc(contexto.db, 'avaliacoesPublicas', String(chave), 'itens', uid))
  invalidarCacheAvaliacoesPublicas(chave)
}

export async function ocultarAvaliacaoPublicaFirebase(chave, userId, oculto = true) {
  if (!firebaseConfigurado || !chave || !userId) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, updateDoc } = contexto.firestore
  await updateDoc(
    doc(contexto.db, 'avaliacoesPublicas', String(chave), 'itens', String(userId)),
    { oculto: Boolean(oculto) },
  )
  invalidarCacheAvaliacoesPublicas(chave)
  return true
}


/* ------------------------------------------------------------------
 * Dublagens — dublador brasileiro de cada ator, separado por obra.
 * Um documento por título: dublagens/{chave}  (ex.: "filme:603")
 *   { chave, atores: { [atorId]: { id, nome, foto, atualizadoEm } } }
 * `id` é o id do dublador no TMDB quando existir; dubladores cadastrados
 * manualmente ficam com id null.
 * ------------------------------------------------------------------ */
export async function carregarDublagensFirebase(chave) {
  const vazio = { atores: {}, fonte: null, autoImport: null }
  if (!firebaseConfigurado || !chave) return vazio

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'dublagens', String(chave)))
  if (!snapshot.exists()) return vazio
  const dados = snapshot.data() || {}
  return {
    atores: dados.atores && typeof dados.atores === 'object' ? dados.atores : {},
    // links salvos antes da correção do endereço da wiki tinham um "/pt-br" que não existe
    fonte: dados.fonte?.url
      ? { nome: String(dados.fonte.nome || ''), url: String(dados.fonte.url).replace('dublagem.fandom.com/pt-br/', 'dublagem.fandom.com/') }
      : null,
    autoImport: dados.autoImport?.status
      ? { status: String(dados.autoImport.status), em: Number(dados.autoImport.em) || 0 }
      : null,
  }
}

/* Crédito da fonte dos dados de dublagem (ex.: página da Dublagem Wiki) */
export async function salvarFonteDublagemFirebase(chave, fonte) {
  if (!firebaseConfigurado || !chave || !fonte?.url) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'dublagens', String(chave)),
    {
      chave: String(chave),
      fonte: {
        nome: String(fonte.nome || '').slice(0, 80),
        url: String(fonte.url).slice(0, 500),
        importadoEm: Date.now(),
      },
    },
    { merge: true },
  )
  return true
}

/*
 * Índice reverso: dubladores/{idTmdbDoDublador}
 *   { obras: { "<chave>|<atorId>": { chave, tipo, id, titulo, poster, ano,
 *                                   atorId, atorNome, atorFoto, personagem } } }
 * É o que alimenta a seção "Dublagens" na página da pessoa.
 * Gravado no mesmo batch da dublagem, então os dois nunca ficam divergentes.
 */
const chaveIndiceDublagem = (chave, atorId) => `${chave}|${atorId}`

/*
 * Formato por ator: atores[atorId] = { lista: [{ id, nome, foto, estudio, temporadas }], atualizadoEm }
 * O formato antigo ({ id, nome, foto }) continua sendo lido pela store.
 *
 * Toda gravação de dublagem mexe em três lugares, sempre no mesmo lote:
 *   dublagens/{obra}          quem dubla cada ator nesta obra
 *   dubladores/{dublador}     obras de cada dublador (página do dublador)
 *   atoresDublados/{ator}     quem já dublou cada ator (página do ator)
 * Vários atores de uma obra vão num lote só: cada documento é gravado uma vez.
 */
const idValidoDublagem = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
const textoDublagem = (v, max) => (v ? String(v).trim().slice(0, max) : null)

function limparListaDublagem(lista, tipo) {
  const limpa = (Array.isArray(lista) ? lista : [])
    .map((d) => {
      const id = idValidoDublagem(d?.id)
      const nome = textoDublagem(d?.nome, 120)
      return {
        id,
        // sem TMDB: id do próprio app ("mw-nome"), para ter página e índice
        local: id ? null : (typeof d?.local === 'string' && d.local.startsWith('mw-') ? d.local.slice(0, 90) : idLocalDe(nome)),
        nome,
        foto: textoDublagem(d?.foto, 300),
        estudio: limparNomeEstudio(d?.estudio),
        temporadas: tipo === 'serie' ? limparTemporadas(d?.temporadas) : [],
      }
    })
    .filter((d) => d.nome)
    .slice(0, 10)
  // temporadas só fazem sentido quando há mais de um dublador
  if (limpa.length === 1) limpa[0].temporadas = []
  return limpa
}

/*
 * entradas: [{ ator: { id, nome, foto, personagem }, lista: [...], anteriores: [...] }]
 * extras:   { fonte?: { nome, url }, autoImport?: { status, pagina? } }
 */
export async function salvarDublagensEmLoteFirebase(chave, entradas = [], obra = {}, extras = {}) {
  if (!firebaseConfigurado || !chave) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, writeBatch, deleteField } = contexto.firestore
  const agora = Date.now()
  const tipo = obra.tipo === 'serie' ? 'serie' : 'filme'
  const dadosObra = {
    chave: String(chave),
    tipo,
    id: idValidoDublagem(obra.id),
    titulo: String(obra.titulo || '').slice(0, 200),
    poster: textoDublagem(obra.poster, 300),
    ano: obra.ano ? String(obra.ano).slice(0, 4) : null,
  }

  const atores = {}                // dublagens/{obra}.atores
  const porDublador = new Map()    // dubladorId -> { nome?, obras: {} }
  const porAtor = new Map()        // atorId -> { nome, obras: {} }
  const noDublador = (id) => {
    if (!porDublador.has(id)) porDublador.set(id, { obras: {} })
    return porDublador.get(id)
  }

  for (const { ator, lista, anteriores = [] } of entradas) {
    const atorId = idValidoDublagem(ator?.id)
    if (!atorId) continue
    const limpa = limparListaDublagem(lista, tipo)
    const chaveIndice = chaveIndiceDublagem(chave, atorId)

    atores[String(atorId)] = limpa.length ? { lista: limpa, atualizadoEm: agora } : deleteField()

    // sai do índice de quem deixou a lista (TMDB ou id local)
    const chaveDublador = (d) => (idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))
    const idsNovos = new Set(limpa.map(chaveDublador).filter(Boolean))
    for (const d of anteriores) {
      const idAnterior = chaveDublador(d)
      if (idAnterior && !idsNovos.has(idAnterior)) noDublador(idAnterior).obras[chaveIndice] = deleteField()
    }
    // entra/atualiza no índice de cada dublador (com ou sem TMDB)
    for (const d of limpa) {
      const idIndice = chaveDublador(d)
      if (!idIndice) continue
      const alvo = noDublador(idIndice)
      alvo.nome = d.nome
      alvo.obras[chaveIndice] = {
        ...dadosObra,
        atorId,
        atorNome: String(ator.nome || '').slice(0, 120),
        atorFoto: textoDublagem(ator.foto, 300),
        personagem: textoDublagem(ator.personagem, 200),
        estudio: d.estudio,
        temporadas: d.temporadas,
        atualizadoEm: agora,
      }
    }
    // índice do ator
    porAtor.set(atorId, {
      nome: String(ator.nome || '').slice(0, 120),
      obras: {
        [String(chave)]: limpa.length
          ? { ...dadosObra, personagem: textoDublagem(ator.personagem, 200), lista: limpa, atualizadoEm: agora }
          : deleteField(),
      },
    })
  }

  // monta as gravações: cada documento aparece uma única vez
  const gravacoes = []
  const docObra = { chave: String(chave), atores }
  if (extras.fonte?.url) {
    docObra.fonte = {
      nome: String(extras.fonte.nome || '').slice(0, 80),
      url: String(extras.fonte.url).slice(0, 500),
      importadoEm: agora,
    }
  }
  if (extras.autoImport?.status) {
    docObra.autoImport = {
      status: String(extras.autoImport.status),
      pagina: textoDublagem(extras.autoImport.pagina, 300),
      em: agora,
    }
  }
  gravacoes.push([doc(contexto.db, 'dublagens', String(chave)), docObra])
  for (const [id, dados] of porDublador) {
    const valor = { obras: dados.obras }
    if (dados.nome) Object.assign(valor, { id: /^\d+$/.test(String(id)) ? Number(id) : id, nome: dados.nome })
    gravacoes.push([doc(contexto.db, 'dubladores', String(id)), valor])
  }
  for (const [id, dados] of porAtor) {
    gravacoes.push([doc(contexto.db, 'atoresDublados', String(id)), { id, nome: dados.nome, obras: dados.obras }])
  }
  // índice leve das pessoas sem TMDB (busca): só o nome; a foto vem do complemento
  const locais = {}
  for (const [id, dados] of porDublador) {
    if (String(id).startsWith('mw-') && dados.nome) locais[id] = { n: String(dados.nome).slice(0, 120) }
  }
  if (Object.keys(locais).length) {
    gravacoes.push([doc(contexto.db, 'indices', 'pessoasLocais'), { pessoas: locais, atualizadoEm: agora }])
  }

  // lotes de até 450 gravações (limite do Firestore é 500)
  for (let i = 0; i < gravacoes.length; i += 450) {
    const batch = writeBatch(contexto.db)
    for (const [ref, valor] of gravacoes.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  if (Object.keys(locais).length) juntarNoIndiceLocais(locais)
  return true
}

/* Um ator só (modal de cadastro manual) */
export async function salvarDublagemFirebase(chave, ator, lista = [], anteriores = [], obra = {}) {
  return salvarDublagensEmLoteFirebase(chave, [{ ator, lista, anteriores }], obra)
}

/* Marca a tentativa de importação automática sem mexer nos dubladores */
export async function marcarAutoImportFirebase(chave, status, pagina = null) {
  if (!firebaseConfigurado || !chave) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, setDoc } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'dublagens', String(chave)),
    { chave: String(chave), autoImport: { status: String(status), pagina: pagina ? String(pagina).slice(0, 300) : null, em: Date.now() } },
    { merge: true },
  )
  return true
}

export async function carregarDubladoresDoAtorFirebase(atorId) {
  if (!firebaseConfigurado || !atorId) return []

  const contexto = await obterContextoFirestore()
  if (!contexto) return []

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'atoresDublados', String(atorId)))
  const obras = snapshot.exists() ? snapshot.data()?.obras : null
  if (!obras || typeof obras !== 'object') return []
  return Object.values(obras)
    .filter((o) => o?.chave && Array.isArray(o.lista) && o.lista.length)
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
}

/*
 * Sincroniza o nome e a foto de uma pessoa nos registros de dublagem.
 * Nome e foto ficam copiados nos registros (para as telas não precisarem
 * consultar o TMDB); quando a pessoa é corrigida no TMDB, isto atualiza as cópias:
 *   - como dublador: dubladores/{id}, a lista da obra em dublagens/{obra}
 *     e a lista em atoresDublados/{ator}
 *   - como ator dublado: atoresDublados/{id} e a entrada da obra em dubladores/{d}
 * Devolve a quantidade de documentos atualizados.
 */
export async function sincronizarPessoaFirebase(pessoaId, { nome, foto }) {
  const id = Number(pessoaId)
  if (!firebaseConfigurado || !id || !nome) return 0

  const contexto = await obterContextoFirestore()
  if (!contexto) return 0

  const { doc, getDoc, writeBatch } = contexto.firestore
  const db = contexto.db
  const nomeLimpo = String(nome).slice(0, 120)
  const fotoLimpa = foto ? String(foto).slice(0, 300) : null
  const atualizarNaLista = (lista) =>
    (Array.isArray(lista) ? lista : []).map((d) => (Number(d?.id) === id ? { ...d, nome: nomeLimpo, foto: fotoLimpa } : d))

  const gravacoes = new Map() // caminho -> [ref, valor]; um documento por gravação
  const juntar = (colecao, docId, valor) => {
    const caminho = `${colecao}/${docId}`
    const atual = gravacoes.get(caminho)
    if (!atual) { gravacoes.set(caminho, [doc(db, colecao, String(docId)), valor]); return }
    // mescla mapas aninhados (obras / atores) de gravações no mesmo documento
    for (const [k, v] of Object.entries(valor)) {
      atual[1][k] = v && typeof v === 'object' && !Array.isArray(v) && atual[1][k] && typeof atual[1][k] === 'object'
        ? { ...atual[1][k], ...v }
        : v
    }
  }
  const lerDoc = async (colecao, docId) => {
    const snap = await getDoc(doc(db, colecao, String(docId)))
    return snap.exists() ? snap.data() || {} : null
  }

  // 1) como dublador
  const comoDublador = await lerDoc('dubladores', id)
  if (comoDublador) {
    juntar('dubladores', id, { id, nome: nomeLimpo })
    for (const entrada of Object.values(comoDublador.obras || {})) {
      if (!entrada?.chave || !entrada?.atorId) continue
      const obra = await lerDoc('dublagens', entrada.chave)
      const lista = obra?.atores?.[String(entrada.atorId)]?.lista
      if (Array.isArray(lista)) {
        juntar('dublagens', entrada.chave, {
          chave: String(entrada.chave),
          atores: { [String(entrada.atorId)]: { lista: atualizarNaLista(lista) } },
        })
      }
      const ator = await lerDoc('atoresDublados', entrada.atorId)
      const listaAtor = ator?.obras?.[String(entrada.chave)]?.lista
      if (Array.isArray(listaAtor)) {
        juntar('atoresDublados', entrada.atorId, {
          obras: { [String(entrada.chave)]: { lista: atualizarNaLista(listaAtor) } },
        })
      }
    }
  }

  // 2) como ator dublado
  const comoAtor = await lerDoc('atoresDublados', id)
  if (comoAtor) {
    juntar('atoresDublados', id, { id, nome: nomeLimpo })
    for (const obra of Object.values(comoAtor.obras || {})) {
      for (const d of obra?.lista || []) {
        const dubladorId = Number(d?.id)
        if (!dubladorId || !obra.chave) continue
        juntar('dubladores', dubladorId, {
          obras: { [`${obra.chave}|${id}`]: { atorNome: nomeLimpo, atorFoto: fotoLimpa } },
        })
      }
    }
  }

  const lista = [...gravacoes.values()]
  for (let i = 0; i < lista.length; i += 450) {
    const batch = writeBatch(db)
    for (const [ref, valor] of lista.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  return lista.length
}

/*
 * Transfere dublagens de uma pessoa (origem) para outra (destino), em lote.
 * Uso típico: a importação ligou um homônimo errado em várias obras.
 * chavesIndice: ["<obra>|<atorId>", ...] — entradas de dubladores/{origem}.obras a transferir.
 * Em cada obra a pessoa é trocada na lista do ator, mantendo estúdio e temporadas;
 * se o destino já estava na lista, as duas entradas viram uma só.
 * Devolve { transferidas, atores: [atorId], obras: [chave] }.
 */
export async function transferirDublagensFirebase(origemId, destino, chavesIndice = []) {
  // origem pode ser um id do TMDB ou um id local ("mw-nome", pessoa sem TMDB)
  const origem = /^\d+$/.test(String(origemId)) ? String(Number(origemId)) : String(origemId || '')
  const destinoId = idValidoDublagem(destino?.id) ? String(idValidoDublagem(destino.id)) : (destino?.local || idLocalDe(destino?.nome || ''))
  const vazio = { transferidas: 0, atores: [], obras: [] }
  if (!firebaseConfigurado || !origem || !destinoId || origem === String(destinoId) || !destino?.nome) return vazio
  const ehOrigem = (d) => (d?.id ? String(Number(d.id)) === origem : (d?.local || idLocalDe(d?.nome || '')) === origem)
  const ehDestino = (d) => (d?.id ? String(Number(d.id)) === String(destinoId) : (d?.local || idLocalDe(d?.nome || '')) === String(destinoId))

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio

  const { doc, getDoc, writeBatch, deleteField } = contexto.firestore
  const db = contexto.db
  const nomeDestino = String(destino.nome).slice(0, 120)
  const fotoDestino = destino.foto ? String(destino.foto).slice(0, 300) : null
  const destinoLocal = !idValidoDublagem(destino?.id) ? String(destinoId) : null
  const lerDoc = async (colecao, docId) => {
    const snap = await getDoc(doc(db, colecao, String(docId)))
    return snap.exists() ? snap.data() || {} : null
  }

  // troca a origem pelo destino numa lista de dubladores
  const trocarNaLista = (lista) => {
    const itens = Array.isArray(lista) ? lista : []
    const daOrigem = itens.find(ehOrigem)
    if (!daOrigem) return { lista: itens, entrada: itens.find(ehDestino) || null }
    const jaTemDestino = itens.find(ehDestino)
    let nova
    if (jaTemDestino) {
      const temporadas = [...new Set([...(jaTemDestino.temporadas || []), ...(daOrigem.temporadas || [])])].sort((a, b) => a - b)
      nova = itens
        .filter((d) => !ehOrigem(d))
        .map((d) => (ehDestino(d)
          ? { ...d, id: idValidoDublagem(destino?.id), local: destinoLocal, nome: nomeDestino, foto: fotoDestino || d.foto || null, estudio: d.estudio || daOrigem.estudio || null, temporadas }
          : d))
    } else {
      nova = itens.map((d) => (ehOrigem(d) ? { ...d, id: idValidoDublagem(destino?.id), local: destinoLocal, nome: nomeDestino, foto: fotoDestino } : d))
    }
    // com um dublador só, temporadas não se aplicam
    if (nova.length === 1) nova = [{ ...nova[0], temporadas: [] }]
    return { lista: nova, entrada: nova.find(ehDestino) || null }
  }

  const indiceOrigem = await lerDoc('dubladores', origem)
  const entradas = Object.entries(indiceOrigem?.obras || {})
    .filter(([k, v]) => chavesIndice.includes(k) && v?.chave && v?.atorId)

  const gravacoes = new Map()
  const juntar = (colecao, docId, valor) => {
    const caminho = `${colecao}/${docId}`
    const atual = gravacoes.get(caminho)
    if (!atual) { gravacoes.set(caminho, [doc(db, colecao, String(docId)), valor]); return }
    for (const [k, v] of Object.entries(valor)) {
      atual[1][k] = v && typeof v === 'object' && !Array.isArray(v) && atual[1][k] && typeof atual[1][k] === 'object'
        ? { ...atual[1][k], ...v }
        : v
    }
  }

  const atores = new Set()
  const obras = new Set()
  for (const [chaveIndice, entrada] of entradas) {
    const { chave, atorId } = entrada
    const obra = await lerDoc('dublagens', chave)
    const lista = obra?.atores?.[String(atorId)]?.lista
    let entradaDestino = null
    if (Array.isArray(lista)) {
      const r = trocarNaLista(lista)
      entradaDestino = r.entrada
      juntar('dublagens', chave, { chave: String(chave), atores: { [String(atorId)]: { lista: r.lista, atualizadoEm: Date.now() } } })
    }
    const ator = await lerDoc('atoresDublados', atorId)
    const listaAtor = ator?.obras?.[String(chave)]?.lista
    if (Array.isArray(listaAtor)) {
      juntar('atoresDublados', atorId, { obras: { [String(chave)]: { lista: trocarNaLista(listaAtor).lista } } })
    }
    // índice: sai da origem, entra no destino (com o estúdio/temporadas que ficaram)
    juntar('dubladores', origem, { obras: { [chaveIndice]: deleteField() } })
    juntar('dubladores', destinoId, {
      id: idValidoDublagem(destino?.id),
      local: destinoLocal,
      nome: nomeDestino,
      obras: {
        [chaveIndice]: {
          ...entrada,
          estudio: entradaDestino?.estudio ?? entrada.estudio ?? null,
          temporadas: entradaDestino?.temporadas ?? [],
          atualizadoEm: Date.now(),
        },
      },
    })
    atores.add(Number(atorId))
    obras.add(String(chave))
  }

  // destino sem TMDB entra no índice leve da busca
  const destinoLocalId = String(destinoId).startsWith('mw-') && nomeDestino ? String(destinoId) : null
  if (destinoLocalId && entradas.length) {
    juntar('indices', 'pessoasLocais', { pessoas: { [destinoLocalId]: { n: String(nomeDestino).slice(0, 120) } }, atualizadoEm: Date.now() })
  }

  const lista = [...gravacoes.values()]
  for (let i = 0; i < lista.length; i += 450) {
    const batch = writeBatch(db)
    for (const [ref, valor] of lista.slice(i, i + 450)) batch.set(ref, valor, { merge: true })
    await batch.commit()
  }
  if (destinoLocalId && entradas.length) juntarNoIndiceLocais({ [destinoLocalId]: { n: String(nomeDestino).slice(0, 120) } })
  return { transferidas: entradas.length, atores: [...atores], obras: [...obras] }
}

export async function carregarPerfilEDublagensDoDubladorFirebase(dubladorId) {
  if (!firebaseConfigurado || !dubladorId) return { obras: [], perfil: null }

  const contexto = await obterContextoFirestore()
  if (!contexto) return { obras: [], perfil: null }

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'dubladores', String(dubladorId)))
  if (!snapshot.exists()) return { obras: [], perfil: null }

  const dados = snapshot.data() || {}
  const obras = dados.obras && typeof dados.obras === 'object'
    ? Object.values(dados.obras)
      .filter((o) => o?.chave && o?.id)
      .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
    : []

  const perfil = {
    nome: typeof dados.nome === 'string' ? dados.nome : '',
    falecido: dados.falecido === true,
    emAtividade: dados.emAtividade === true,
    // situação: ativo | aposentado | falecido (null = nunca definida → em atividade)
    situacao: ['ativo', 'aposentado', 'falecido'].includes(dados.situacao) ? dados.situacao : null,
    urlApoio: typeof dados.urlApoio === 'string' ? dados.urlApoio : '',
  }

  return { obras, perfil }
}

export async function carregarDublagensDoDubladorFirebase(dubladorId) {
  const resultado = await carregarPerfilEDublagensDoDubladorFirebase(dubladorId)
  return resultado.obras
}

export async function salvarPerfilDubladorFirebase(dubladorId, perfil = {}) {
  if (!firebaseConfigurado || !dubladorId) return false

  const contexto = await obterContextoFirestore()
  if (!contexto) return false

  const { doc, setDoc } = contexto.firestore
  const url = String(perfil.urlApoio || '').trim()
  await setDoc(
    doc(contexto.db, 'dubladores', String(dubladorId)),
    {
      id: /^\d+$/.test(String(dubladorId)) ? Number(dubladorId) : String(dubladorId),
      falecido: perfil.falecido === true,
      emAtividade: perfil.emAtividade === true,
      situacao: ['ativo', 'aposentado', 'falecido'].includes(perfil.situacao) ? perfil.situacao : null,
      urlApoio: url || null,
      perfilAtualizadoEm: Date.now(),
    },
    { merge: true },
  )
  return true
}

/* ------------------------------------------------------------------
 * Estúdios de dublagem — lista compartilhada: estudios/{slug} = { nome }
 * O slug como id evita duplicados ("Dublavídeo" e "dublavideo" viram o mesmo).
 * ------------------------------------------------------------------ */
export const slugEstudio = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

/*
 * Nome de estúdio limpo. Importações antigas gravaram o resto da linha do
 * infobox junto ("Megassom|direção_de_dublagem_1=..."): fica só o que vem antes do "|".
 */
export function limparNomeEstudio(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split('|')[0]
    .replace(/[[\]{}]/g, '')          // colchetes/chaves soltos: "[Master Sound", "VTI }}"
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')  // "Álamo - SP" -> "Álamo"
    .replace(/\s+/g, ' ').trim()
    .slice(0, 120)
  // "?", "?-SP", "-": estúdio desconhecido; "RJ", "São Paulo": só o local
  // menos de 2 letras/números ("a", "-") não é nome
  if (!limpo || limpo.startsWith('?') || limpo.normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}

export async function carregarEstudiosFirebase() {
  if (!firebaseConfigurado) return []

  const contexto = await obterContextoFirestore()
  if (!contexto) return []

  const { collection, getDocs } = contexto.firestore
  const snapshot = await getDocs(collection(contexto.db, 'estudios'))
  // nomes com lixo de importação viram o nome certo; duplicados pelo slug somem
  const porId = new Map()
  for (const item of snapshot.docs) {
    const nome = limparNomeEstudio(item.data()?.nome)
    const id = slugEstudio(nome)
    if (id && !porId.has(id)) porId.set(id, { id, nome })
  }
  return [...porId.values()]
}

export async function salvarEstudioFirebase(nome) {
  const limpo = limparNomeEstudio(nome)
  const id = slugEstudio(limpo)
  if (!firebaseConfigurado || !id) return null

  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', id), { nome: limpo, criadoEm: Date.now() }, { merge: true })
  return { id, nome: limpo }
}


/* ------------------------------------------------------------------
 * Complemento local de pessoas: pessoas/{id}
 *   id = id do TMDB ("1234") ou id local ("mw-nome") para quem não tem TMDB.
 *   { nome?, foto?, biografia?, localNascimento?, nascimento?, falecimento?, atualizadoEm }
 * Para quem tem TMDB, cada campo só aparece quando o TMDB não tem aquele dado.
 * ------------------------------------------------------------------ */
const CAMPOS_PESSOA = ['nome', 'foto', 'biografia', 'localNascimento', 'nascimento', 'falecimento', 'situacao']
const LIMITES_PESSOA = { nome: 120, foto: 500, biografia: 5000, localNascimento: 160, nascimento: 10, falecimento: 10, situacao: 12 }
// campos em que o dado local prevalece sobre o TMDB ("Usar: Meu")
const CAMPOS_SOBREPOR = ['foto', 'biografia', 'localNascimento', 'nascimento', 'falecimento', 'situacao']

function lerComplementoPessoa(dados) {
  const saida = {}
  for (const campo of CAMPOS_PESSOA) {
    if (typeof dados?.[campo] === 'string' && dados[campo].trim()) saida[campo] = dados[campo]
  }
  if (!['ativo', 'aposentado', 'falecido'].includes(saida.situacao)) delete saida.situacao
  const sobrepor = Array.isArray(dados?.sobrepor) ? dados.sobrepor.filter((c) => CAMPOS_SOBREPOR.includes(c)) : []
  if (sobrepor.length) saida.sobrepor = sobrepor
  return saida
}

/*
 * Índice leve das pessoas sem TMDB: indices/pessoasLocais
 *   { pessoas: { "mw-nome": { n: nome, f: foto|null } }, atualizadoEm }
 * A busca lê só este documento (uma vez, com cache em memória), em vez das
 * coleções pessoas/ e dubladores/ inteiras. É mantido em toda gravação de
 * dublagem e de complemento de pessoa sem TMDB.
 * Se ainda não existir, é montado uma vez a partir das coleções (migração).
 */
const CACHE_INDICE_LOCAIS = 10 * 60 * 1000
let indiceLocais = null // { em, pessoas } | null
let indiceLocaisEmVoo = null

const refIndiceLocais = (contexto) => contexto.firestore.doc(contexto.db, 'indices', 'pessoasLocais')

// Atualiza o cache em memória depois de uma gravação (sem nova leitura)
function juntarNoIndiceLocais(entradas) {
  if (!indiceLocais) return
  for (const [id, valor] of Object.entries(entradas)) {
    indiceLocais.pessoas[id] = { ...(indiceLocais.pessoas[id] || {}), ...valor }
  }
}

async function montarIndiceLocais(contexto) {
  const { collection, getDocs, setDoc } = contexto.firestore
  const [pessoasSnap, dubladoresSnap] = await Promise.all([
    getDocs(collection(contexto.db, 'pessoas')),
    getDocs(collection(contexto.db, 'dubladores')),
  ])
  const pessoas = {}
  const adicionar = (docSnap) => {
    if (!docSnap.id.startsWith('mw-')) return
    const dados = docSnap.data() || {}
    const nome = String(dados.nome || '').trim()
    const atual = pessoas[docSnap.id] || {}
    pessoas[docSnap.id] = {
      n: (atual.n || nome).slice(0, 120),
      f: atual.f || (typeof dados.foto === 'string' && dados.foto ? dados.foto.slice(0, 500) : null),
    }
  }
  pessoasSnap.forEach(adicionar)   // complemento primeiro: nome/foto corrigidos à mão ganham
  dubladoresSnap.forEach(adicionar)
  for (const [id, p] of Object.entries(pessoas)) if (!p.n) delete pessoas[id]
  // grava para as próximas buscas (só admin consegue; para os outros, fica só em memória)
  try {
    await setDoc(refIndiceLocais(contexto), { pessoas, atualizadoEm: Date.now() })
  } catch (erro) {
    console.info('[Must Watch] Índice de pessoas locais montado só nesta sessão:', erro?.code || erro)
  }
  return pessoas
}

async function carregarIndiceLocais() {
  if (indiceLocais && Date.now() - indiceLocais.em < CACHE_INDICE_LOCAIS) return indiceLocais.pessoas
  if (indiceLocaisEmVoo) return indiceLocaisEmVoo
  indiceLocaisEmVoo = (async () => {
    const contexto = await obterContextoFirestore()
    if (!contexto) return {}
    const snap = await contexto.firestore.getDoc(refIndiceLocais(contexto))
    const pessoas = snap.exists() && snap.data()?.pessoas && typeof snap.data().pessoas === 'object'
      ? snap.data().pessoas
      : await montarIndiceLocais(contexto)
    indiceLocais = { em: Date.now(), pessoas }
    return pessoas
  })().finally(() => { indiceLocaisEmVoo = null })
  return indiceLocaisEmVoo
}

export async function buscarPessoasLocaisFirebase(texto, limite = 8) {
  const busca = String(texto || '').trim()
  if (!firebaseConfigurado || busca.length < 2) return []

  const normalizar = (valor) => String(valor || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR').trim()
  const termo = normalizar(busca)

  try {
    const pessoas = await carregarIndiceLocais()
    const encontrados = []
    for (const [id, p] of Object.entries(pessoas)) {
      const nome = String(p?.n || '').trim()
      const nomeNormalizado = normalizar(nome)
      if (!nome || !nomeNormalizado.includes(termo)) continue
      encontrados.push({ id: null, local: id, nome, foto: p.f || null, ordem: nomeNormalizado.startsWith(termo) ? 0 : 1, chaveOrdem: nomeNormalizado })
    }
    return encontrados
      .sort((a, b) => a.ordem - b.ordem || a.chaveOrdem.localeCompare(b.chaveOrdem, 'pt-BR'))
      .slice(0, limite)
      .map(({ ordem, chaveOrdem, ...pessoa }) => pessoa)
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível buscar pessoas locais:', erro)
    return []
  }
}

/*
 * Dubladores com dados faltando (admin): lê dubladores/ e pessoas/ uma vez cada.
 * "Faltando" = campos que a wiki pode preencher e que o complemento local não tem.
 * Ordena por número de obras: quem aparece mais vem primeiro.
 */
export const CAMPOS_PERFIL_WIKI = ['foto', 'biografia', 'nascimento', 'localNascimento', 'situacao']

export async function listarDubladoresIncompletosFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const [dubladoresSnap, pessoasSnap] = await Promise.all([
    getDocs(collection(contexto.db, 'dubladores')),
    getDocs(collection(contexto.db, 'pessoas')),
  ])
  const complementos = new Map()
  pessoasSnap.forEach((d) => complementos.set(d.id, lerComplementoPessoa(d.data())))

  const lista = []
  dubladoresSnap.forEach((d) => {
    const dados = d.data() || {}
    const complemento = complementos.get(d.id) || {}
    const nome = String(complemento.nome || dados.nome || '').trim()
    if (!nome) return
    const faltando = CAMPOS_PERFIL_WIKI.filter((c) => !complemento[c])
    if (!faltando.length) return
    const obras = dados.obras && typeof dados.obras === 'object' ? Object.keys(dados.obras).length : 0
    lista.push({ id: d.id, nome: nome.slice(0, 120), faltando, obras })
  })
  return lista.sort((a, b) => b.obras - a.obras || a.nome.localeCompare(b.nome, 'pt-BR'))
}

export async function carregarPessoaFirebase(pessoaId) {
  if (!firebaseConfigurado || !pessoaId) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'pessoas', String(pessoaId)))
  return snap.exists() ? lerComplementoPessoa(snap.data()) : null
}

/* Vários de uma vez (cartões do elenco): consultas de até 30 ids */
export async function carregarPessoasFirebase(ids = []) {
  const unicos = [...new Set(ids.map(String).filter(Boolean))]
  if (!firebaseConfigurado || !unicos.length) return {}
  const contexto = await obterContextoFirestore()
  if (!contexto) return {}
  const { collection, documentId, getDocs, query, where } = contexto.firestore
  const resultado = {}
  for (let i = 0; i < unicos.length; i += 30) {
    const bloco = unicos.slice(i, i + 30)
    const snap = await getDocs(query(collection(contexto.db, 'pessoas'), where(documentId(), 'in', bloco)))
    snap.forEach((d) => { resultado[d.id] = lerComplementoPessoa(d.data()) })
  }
  return resultado
}

export async function salvarPessoaFirebase(pessoaId, dados = {}) {
  if (!firebaseConfigurado || !pessoaId) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, deleteField } = contexto.firestore
  const valor = { atualizadoEm: Date.now() }
  for (const campo of CAMPOS_PESSOA) {
    const texto = typeof dados[campo] === 'string' ? dados[campo].trim().slice(0, LIMITES_PESSOA[campo]) : ''
    valor[campo] = texto || deleteField() // campo vazio = remove
  }
  if (valor.situacao && typeof valor.situacao === 'string' && !['ativo', 'aposentado', 'falecido'].includes(valor.situacao)) {
    valor.situacao = deleteField()
  }
  const sobrepor = Array.isArray(dados.sobrepor) ? [...new Set(dados.sobrepor.filter((c) => CAMPOS_SOBREPOR.includes(c)))] : []
  valor.sobrepor = sobrepor.length ? sobrepor : deleteField()
  await setDoc(doc(contexto.db, 'pessoas', String(pessoaId)), valor, { merge: true })
  // pessoa sem TMDB: nome/foto também no índice leve da busca
  if (String(pessoaId).startsWith('mw-')) {
    const entrada = { f: typeof valor.foto === 'string' ? valor.foto : null }
    if (typeof valor.nome === 'string') entrada.n = valor.nome
    try {
      await setDoc(doc(contexto.db, 'indices', 'pessoasLocais'), { pessoas: { [String(pessoaId)]: entrada }, atualizadoEm: Date.now() }, { merge: true })
      juntarNoIndiceLocais({ [String(pessoaId)]: entrada })
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível atualizar o índice de pessoas locais:', erro)
    }
  }
  return true
}


/*
 * Páginas da wiki que já viraram dublagem (pelo link salvo como fonte).
 * Recebe links de páginas e devolve os que já existem — até 30 por consulta.
 * Usado pela importação em lote para pular o que já foi feito sem abrir cada página.
 */
export async function paginasJaImportadasFirebase(urls = []) {
  const unicos = [...new Set(urls.filter(Boolean))]
  if (!firebaseConfigurado || !unicos.length) return new Set()
  const contexto = await obterContextoFirestore()
  if (!contexto) return new Set()
  const { collection, getDocs, query, where } = contexto.firestore
  const achadas = new Set()
  for (let i = 0; i < unicos.length; i += 30) {
    const bloco = unicos.slice(i, i + 30)
    const snap = await getDocs(query(collection(contexto.db, 'dublagens'), where('fonte.url', 'in', bloco)))
    snap.forEach((d) => {
      const url = d.data()?.fonte?.url
      if (url) achadas.add(url)
    })
  }
  return achadas
}
