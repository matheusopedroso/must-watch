/*
 * Firebase — sincronização da conta do Must Watch.
 *
 * O SDK do Firebase é carregado sob demanda. Isso mantém o bundle inicial
 * pequeno; a aplicação pode renderizar enquanto Auth/Firestore chegam em
 * chunks separados.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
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
let signInAnonymouslyFn = null

async function prepararAuth() {
  if (!firebaseConfigurado) return null
  if (auth) return { auth, signInAnonymously: signInAnonymouslyFn }
  if (authInicializando) return authInicializando

  authInicializando = (async () => {
    const [{ initializeApp, getApps }, { getAuth, signInAnonymously, setPersistence, browserLocalPersistence }] =
      await Promise.all([import('firebase/app'), import('firebase/auth')])

    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
    auth = getAuth(app)
    signInAnonymouslyFn = signInAnonymously

    try {
      await setPersistence(auth, browserLocalPersistence)
    } catch {
      // A sessão ainda pode funcionar mesmo quando o ambiente bloqueia a
      // persistência explícita do Auth.
    }

    return { auth, signInAnonymously }
  })()

  try {
    return await authInicializando
  } catch (erro) {
    authInicializando = null
    throw erro
  }
}

async function prepararFirestore() {
  if (!firebaseConfigurado) return null
  if (db) return db
  if (firestoreInicializando) return firestoreInicializando

  firestoreInicializando = (async () => {
    const [{ getFirestore }, estado] = await Promise.all([
      import('firebase/firestore/lite'),
      prepararAuth(),
    ])
    if (!estado?.auth || !app) return null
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
  if (!firebaseConfigurado) return null

  const contexto = await prepararAuth()
  if (!contexto?.auth || !contexto?.signInAnonymously) return null

  if (!contexto.auth.currentUser) {
    await contexto.signInAnonymously(contexto.auth)
  }
  return contexto.auth.currentUser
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
