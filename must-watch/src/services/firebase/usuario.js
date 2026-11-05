import { firebaseConfigurado, idDocumento, obterContextoFirestore, obterEstadoContaFirebase } from './base.js'
import { copiaPublica, idPublico, planoPublicas } from '@/utils/listasPublicas'

/*
 * Firebase — dados da conta: histórico, episódios vistos, listas e configurações.
 */
// Estado remoto conhecido das listas por conta. O carregamento inicial preenche
// este cache; gravações posteriores usam-no para enviar apenas documentos
// alterados/excluídos, evitando uma nova leitura da coleção a cada alteração.
const cacheListasFirebase = new Map()

/*
 * Sincronização incremental do histórico e dos episódios vistos.
 * Toda gravação leva `sinc` (hora do servidor); excluir vira "lápide" ({ removido: true, sinc }),
 * para os outros aparelhos saberem. Assim, ao abrir o app, basta buscar o que mudou desde a
 * última vez (`desde`, em ms) em vez das coleções inteiras (antes: 1 leitura por item, a cada abertura).
 * Sem `desde`, carrega tudo (primeira vez no aparelho, troca de conta, ou a cada 7 dias por segurança).
 * Devolve { historico, episodiosVistos, removidos: { historico: [chave], episodios: [chave] }, marca, completo }
 *   marca: maior `sinc` visto (ms) — o próximo `desde`.
 */
const MARGEM_SINC_MS = 5 * 60 * 1000 // relê os últimos minutos: gravações quase simultâneas não escapam
export const msDe = (t) => (typeof t?.toMillis === 'function'
  ? t.toMillis()
  : (Number(t?.seconds) ? Number(t.seconds) * 1000 + Math.floor(Number(t.nanoseconds || 0) / 1e6) : 0))

// tira os campos de controle antes de ir para o aparelho
function itemDoHistorico(dados) {
  const { sinc, removido, ...item } = dados || {}
  return item
}

export async function carregarDadosFirebase(uid, { desde = null } = {}) {
  const vazio = { historico: [], episodiosVistos: {}, reacoes: {}, removidos: { historico: [], episodios: [] }, datasCorrigidas: [], marca: 0, completo: !desde }
  if (!firebaseConfigurado || !uid) return vazio

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio

  const { collection, getDocs, query, where, Timestamp } = contexto.firestore
  const colecao = (nome) => collection(contexto.db, 'usuarios', uid, nome)
  const consulta = (nome) => (desde
    ? query(colecao(nome), where('sinc', '>', Timestamp.fromMillis(Math.max(0, Number(desde) - MARGEM_SINC_MS))))
    : colecao(nome))

  const [historicoSnap, episodiosSnap] = await Promise.all([getDocs(consulta('historico')), getDocs(consulta('episodiosVistos'))])

  const resultado = { ...vazio, reacoes: {}, removidos: { historico: [], episodios: [] }, datasCorrigidas: [], completo: !desde }
  let marca = Number(desde) || 0
  for (const item of historicoSnap.docs) {
    const dados = item.data() || {}
    marca = Math.max(marca, msDe(dados.sinc))
    if (dados.removido) { if (dados.chave) resultado.removidos.historico.push(dados.chave); continue }
    resultado.historico.push(itemDoHistorico(dados))
  }
  for (const item of episodiosSnap.docs) {
    const dados = item.data() || {}
    marca = Math.max(marca, msDe(dados.sinc))
    if (!dados.chave) continue
    if (dados.removido) { resultado.removidos.episodios.push(dados.chave); continue }
    if (dados.quando) resultado.episodiosVistos[dados.chave] = Number(dados.quando)
    if (dados.dataCorrigidaEm) resultado.datasCorrigidas.push(dados.chave) // utils/historico.js: vale a do banco
    // a reação ao episódio (utils/reacoes.js); null = tirada
    if ('reacao' in dados) resultado.reacoes[dados.chave] = dados.reacao || null
  }
  resultado.marca = marca
  return resultado
}

/*
 * Marca de "recomece do zero" da conta (usuarios/{uid}/configuracoes/sinc → resetEm):
 * gravada quando o histórico é apagado inteiro; os outros aparelhos fazem a carga completa.
 */
export async function carregarResetSincFirebase(uid) {
  if (!firebaseConfigurado || !uid) return 0
  const contexto = await obterContextoFirestore()
  if (!contexto) return 0
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'usuarios', uid, 'configuracoes', 'sinc'))
  return snap.exists() ? msDe(snap.data()?.resetEm) : 0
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
        publica: Boolean(dados.publica),
        // o outro lado do filtro de salvarListasFirebase: o que não for lido aqui também se perde
        ...(dados.capa ? { capa: String(dados.capa) } : {}),
        ...(dados.capaArte ? { capaArte: String(dados.capaArte) } : {}),
        ...(dados.banner ? { banner: String(dados.banner) } : {}),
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

/*
 * `identidade` é o nome que a pessoa escolheu em "Editar perfil" (stores/listas.js manda).
 * Vazio, vale o nome da conta Google. A FOTO continua sendo a do Google, de propósito: a
 * escolhida é uma data URL de ~8 kB e a cópia pública é lida por quem navega em "Populares" —
 * oito mil caracteres por lista ali custam banda de todo mundo, para uma miniatura.
 */
export async function salvarListasFirebase(uid, queroVer, listas, identidade = null) {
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

  /*
   * ATENÇÃO: este objeto é um FILTRO, não uma cópia. Campo novo da lista que não estiver aqui
   * funciona no aparelho e desaparece ao abrir em outro — a gravação regrava o documento
   * inteiro, sem merge. `capa` entra só quando existe, para que tirar a capa apague o campo e
   * para que as listas sem capa não contem como alteradas (gravação à toa).
   */
  for (const lista of Array.isArray(listas) ? listas : []) {
    if (!lista?.id) continue
    desejados.set(idDocumento(lista.id), {
      tipo: 'lista',
      id: String(lista.id),
      nome: String(lista.nome || ''),
      criada: Number(lista.criada || Date.now()),
      publica: Boolean(lista.publica),
      ...(lista.capa ? { capa: String(lista.capa) } : {}),
      ...(lista.capa && lista.capaArte ? { capaArte: String(lista.capaArte) } : {}),
      // o banner escolhido (ModalBannerLista.vue): o caminho de uma cena; sem ele, o automático
      ...(lista.banner ? { banner: String(lista.banner) } : {}),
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

  /*
   * Listas públicas: a cópia em listasPublicas/{uid}_{lista} vai no MESMO lote (as duas mudam juntas).
   * Só as listas públicas que mudaram são regravadas; `salvos` nasce 0 e o dono nunca mexe nele.
   */
  const plano = planoPublicas(atual, desejados, alterados.map(([id]) => id))
  if (plano.gravar.length || plano.apagar.length) {
    const perfil = plano.gravar.length ? await obterEstadoContaFirebase().catch(() => null) : null
    const publicas = collection(contexto.db, 'listasPublicas')
    for (const { listaId, nova } of plano.gravar) {
      const lista = listas.find((l) => String(l.id) === String(listaId))
      if (!lista) continue
      const ref = doc(publicas, idPublico(uid, listaId))
      const copia = copiaPublica(lista, uid, { nome: identidade?.nome || perfil?.nome, foto: perfil?.foto })
      // ao publicar, confere (1 leitura, só nessa hora) se outro aparelho já publicou: aí não zera `salvos`
      // (as regras recusariam, e o lote inteiro — com a lista privada — falharia)
      const criar = nova && !(await contexto.firestore.getDoc(ref).then((d) => d.exists()).catch(() => false))
      batch.set(ref, criar ? { ...copia, salvos: 0 } : copia, { merge: true })
    }
    plano.apagar.forEach((listaId) => batch.delete(doc(publicas, idPublico(uid, listaId))))
  }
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

/*
 * O que ficou pela metade no Trakt, gravado pela função de sincronização em um documento
 * só (ver agruparProgresso em functions/traktHistorico.js). UMA leitura, e só para quem
 * tem o Trakt conectado — quem não tem nunca chega aqui.
 * → { [chave]: { progresso, pausadoEm, tipo, id, temporada, episodio } }
 */
export async function carregarProgressoFirebase(uid) {
  if (!firebaseConfigurado || !uid) return null

  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, getDoc } = contexto.firestore
  const snapshot = await getDoc(doc(contexto.db, 'usuarios', uid, 'configuracoes', 'playback'))
  return snapshot.exists() ? (snapshot.data()?.itens || {}) : {}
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
      avisos: config.avisos && typeof config.avisos === 'object' ? config.avisos : {},
      home: config.home && typeof config.home === 'object' ? config.home : {},
      // ATENÇÃO: esta lista é um filtro. Campo novo no snapshotLocal() do stores/config.js
      // que não entre aqui sincroniza no aparelho e some ao trocar de celular.
      aparencia: config.aparencia && typeof config.aparencia === 'object' ? config.aparencia : {},
      naoMostrar: config.naoMostrar && typeof config.naoMostrar === 'object' ? config.naoMostrar : {},
      perfil: config.perfil && typeof config.perfil === 'object' ? config.perfil : {},
      regiao: config.regiao && typeof config.regiao === 'object' ? config.regiao : {},
      foco: typeof config.foco === 'string' ? config.foco.slice(0, 20) : '', // '' = ainda não escolheu
      atualizadoEm: Date.now(),
    },
  )
}

/* o documento do histórico como é gravado (lápide desfeita, marca de sincronia do servidor) */
function documentoDoHistorico(item, serverTimestamp) {
  return {
    ...itemDoHistorico(item),
    adicionado: Number(item.adicionado || Date.now()),
    atualizadoEm: Number(item.atualizadoEm || Date.now()),
    removido: false, // volta a valer se havia uma lápide
    sinc: serverTimestamp(),
  }
}

export async function salvarHistoricoFirebase(uid, item) {
  if (!firebaseConfigurado || !uid || !item?.chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc, serverTimestamp } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'usuarios', uid, 'historico', idDocumento(item.chave)),
    documentoDoHistorico(item, serverTimestamp),
    { merge: true },
  )
}

/*
 * Muitos itens de uma vez (importação): lotes de até 450 gravações por commit (o Firestore
 * aceita 500). Cada documento ainda conta como uma gravação; o ganho é em pedidos e tempo.
 */
const POR_LOTE = 450
export async function salvarHistoricoEmLoteFirebase(uid, itens) {
  const validos = (itens || []).filter((i) => i?.chave)
  if (!firebaseConfigurado || !uid || !validos.length) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, writeBatch, serverTimestamp } = contexto.firestore
  for (let i = 0; i < validos.length; i += POR_LOTE) {
    const lote = writeBatch(contexto.db)
    for (const item of validos.slice(i, i + POR_LOTE)) {
      lote.set(
        doc(contexto.db, 'usuarios', uid, 'historico', idDocumento(item.chave)),
        documentoDoHistorico(item, serverTimestamp),
        { merge: true },
      )
    }
    await lote.commit()
  }
}

/* muitos episódios de uma vez (importação da Netflix): pares [chave, quando], em lotes como o histórico */
export async function salvarEpisodiosEmLoteFirebase(uid, pares) {
  const validos = (pares || []).filter(([chave, quando]) => chave && quando)
  if (!firebaseConfigurado || !uid || !validos.length) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, writeBatch, serverTimestamp } = contexto.firestore
  for (let i = 0; i < validos.length; i += POR_LOTE) {
    const lote = writeBatch(contexto.db)
    for (const [chave, quando] of validos.slice(i, i + POR_LOTE)) {
      lote.set(
        doc(contexto.db, 'usuarios', uid, 'episodiosVistos', idDocumento(chave)),
        { chave, quando: Number(quando), atualizadoEm: Date.now(), removido: false, sinc: serverTimestamp() },
        { merge: true },
      )
    }
    await lote.commit()
  }
}

export async function removerHistoricoFirebase(uid, chave) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  // lápide (em vez de apagar): os outros aparelhos ficam sabendo na próxima sincronização
  const { doc, setDoc, serverTimestamp } = contexto.firestore
  await setDoc(doc(contexto.db, 'usuarios', uid, 'historico', idDocumento(chave)), {
    chave, removido: true, atualizadoEm: Date.now(), sinc: serverTimestamp(),
  })
}

/*
 * reacao: a reação ao episódio (utils/reacoes.js), no mesmo documento — nada a mais por isso.
 * undefined não mexe (marcar o episódio não apaga a reação de outro aparelho); null tira.
 * corrigida: a pessoa mudou o dia ("Visto em…") — marca dataCorrigidaEm (utils/historico.js).
 * Desmarcar regrava o documento inteiro, então marcar de novo começa sem a marca.
 */
export async function salvarEpisodioFirebase(uid, chave, quando, { reacao, corrigida = false } = {}) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc, serverTimestamp } = contexto.firestore
  await setDoc(
    doc(contexto.db, 'usuarios', uid, 'episodiosVistos', idDocumento(chave)),
    {
      chave,
      quando: Number(quando || Date.now()),
      atualizadoEm: Date.now(),
      removido: false,
      sinc: serverTimestamp(),
      ...(reacao !== undefined ? { reacao: reacao || null } : {}),
      ...(corrigida ? { dataCorrigidaEm: Date.now() } : {}),
    },
    { merge: true },
  )
}

export async function removerEpisodioFirebase(uid, chave) {
  if (!firebaseConfigurado || !uid || !chave) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { doc, setDoc, serverTimestamp } = contexto.firestore
  await setDoc(doc(contexto.db, 'usuarios', uid, 'episodiosVistos', idDocumento(chave)), {
    chave, removido: true, atualizadoEm: Date.now(), sinc: serverTimestamp(),
  })
}

export async function limparColecaoFirebase(uid, colecao) {
  if (!firebaseConfigurado || !uid) return

  const contexto = await obterContextoFirestore()
  if (!contexto) return

  const { collection, deleteDoc, getDocs, doc, setDoc, serverTimestamp } = contexto.firestore
  const snapshot = await getDocs(collection(contexto.db, 'usuarios', uid, colecao))
  await Promise.all(snapshot.docs.map((item) => deleteDoc(item.ref)))
  // os outros aparelhos não veem exclusões em massa pela sincronização incremental: recomeçam do zero
  await setDoc(doc(contexto.db, 'usuarios', uid, 'configuracoes', 'sinc'), { resetEm: serverTimestamp() }, { merge: true })
}

/*
 * Séries pausadas e títulos acompanhados (stores/acompanhamento.js), num documento só:
 *   usuarios/{uid}/configuracoes/acompanhamento → { pausadas: {chave: {...}}, acompanhando: {chave: {...}}, atualizadoEm }
 * 1 leitura ao abrir o app; 1 gravação por mudança (pausar, acompanhar).
 */
export async function carregarAcompanhamentoFirebase(uid) {
  if (!firebaseConfigurado || !uid) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'usuarios', uid, 'configuracoes', 'acompanhamento'))
  return snap.exists() ? snap.data() : null
}

export async function salvarAcompanhamentoFirebase(uid, { pausadas = {}, acompanhando = {} } = {}) {
  if (!firebaseConfigurado || !uid) return
  const contexto = await obterContextoFirestore()
  if (!contexto) return
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'usuarios', uid, 'configuracoes', 'acompanhamento'), { pausadas, acompanhando, atualizadoEm: Date.now() })
}
