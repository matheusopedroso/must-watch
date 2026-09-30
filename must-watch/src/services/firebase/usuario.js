import { firebaseConfigurado, idDocumento, obterContextoFirestore } from './base.js'

/*
 * Firebase — dados da conta: histórico, episódios vistos, listas e configurações.
 */
// Estado remoto conhecido das listas por conta. O carregamento inicial preenche
// este cache; gravações posteriores usam-no para enviar apenas documentos
// alterados/excluídos, evitando uma nova leitura da coleção a cada alteração.
const cacheListasFirebase = new Map()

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
