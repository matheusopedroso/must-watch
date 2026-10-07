/*
 * Modo de teste: Firestore com cópia no aparelho (ver services/modoTeste.js).
 * Envolve as funções de leitura do firestore/lite:
 *   getDoc   → "doc:<caminho>"            (documento, inclusive "não existe")
 *   getDocs  → "col:<coleção>" ou "q:<consulta>" (lista de documentos)
 *   getCount → "n:<consulta>"
 * Lido uma vez, depois vem da cópia. As gravações vão para o banco normalmente e
 * atualizam a cópia (documento e lista da coleção); consultas filtradas da coleção
 * gravada são descartadas e relidas na próxima vez.
 * Usa a estrutura interna da consulta (query._query) só para montar a chave: se ela
 * mudar numa versão do Firebase, a consulta simplesmente deixa de ter cópia.
 */
import { economia, lerCopia, guardarCopia, apagarCopia, apagarCopiasSe } from '../modoTeste.js'

const clonar = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const ehObjetoSimples = (v) => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Array.isArray(v))

// valores especiais (deleteField, arrayUnion, serverTimestamp…) não dá para aplicar na cópia
function temValorEspecial(v) {
  if (v === null || typeof v !== 'object') return false
  if (!ehObjetoSimples(v)) return true
  return Object.values(v).some(temValorEspecial)
}

function mesclar(base, novo) {
  const saida = { ...(ehObjetoSimples(base) && !Array.isArray(base) ? base : {}) }
  for (const [k, v] of Object.entries(novo)) {
    saida[k] = ehObjetoSimples(v) && !Array.isArray(v) ? mesclar(saida[k], v) : v
  }
  return saida
}

/* ---------- chaves ---------- */
const pai = (caminho) => caminho.split('/').slice(0, -1).join('/')
const ultimaColecao = (caminho) => caminho.split('/').slice(-2, -1)[0]

function chaveDaConsulta(consulta) {
  if (consulta?.type === 'collection') return { chave: `col:${consulta.path}`, colecao: consulta.path, grupo: null }
  const q = consulta?._query
  if (!q) return null
  try {
    const colecao = q.path?.canonicalString?.() || ''
    const texto = JSON.stringify(
      { p: colecao, g: q.collectionGroup, o: q.explicitOrderBy, f: q.filters, l: q.limit, t: q.limitType, s: q.startAt, e: q.endAt },
      (k, v) => (k === 'keys' || k.startsWith('memoized') ? undefined : v),
    )
    return { chave: `q:${texto}`, colecao, grupo: q.collectionGroup || null }
  } catch {
    return null
  }
}

/* ---------- snapshots reconstruídos a partir da cópia ---------- */
function snapshotDoc(firestore, db, copia) {
  return {
    id: copia.id,
    ref: firestore.doc(db, copia.caminho),
    exists: () => copia.existe,
    data: () => (copia.existe ? clonar(copia.dados) : undefined),
    get: (campo) => (copia.existe ? clonar(copia.dados?.[campo]) : undefined),
  }
}
function snapshotLista(firestore, db, copia) {
  const docs = copia.docs.map((d) => snapshotDoc(firestore, db, { ...d, existe: true }))
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (fn) => docs.forEach(fn) }
}

export function envolverFirestore(firestore, db) {
  const real = firestore

  async function getDoc(ref) {
    const chave = `doc:${ref.path}`
    const copia = await lerCopia(chave)
    if (copia) {
      economia.firestore += 1
      return snapshotDoc(real, db, copia)
    }
    const snap = await real.getDoc(ref)
    const nova = { caminho: ref.path, id: snap.id, existe: snap.exists(), dados: snap.exists() ? clonar(snap.data()) : null }
    guardarCopia(chave, nova)
    return snap
  }

  async function getDocs(consulta) {
    const info = chaveDaConsulta(consulta)
    if (!info) return real.getDocs(consulta)
    const copia = await lerCopia(info.chave)
    if (copia) {
      economia.firestore += Math.max(1, copia.docs.length)
      return snapshotLista(real, db, copia)
    }
    const snap = await real.getDocs(consulta)
    guardarCopia(info.chave, {
      colecao: info.colecao, grupo: info.grupo,
      docs: snap.docs.map((d) => ({ caminho: d.ref.path, id: d.id, dados: clonar(d.data()) })),
    })
    return snap
  }

  async function getCount(consulta) {
    const info = chaveDaConsulta(consulta)
    if (!info) return real.getCount(consulta)
    const chave = `n:${info.chave}`
    const copia = await lerCopia(chave)
    if (copia) {
      economia.firestore += 1
      return { data: () => ({ count: copia.count }) }
    }
    const resultado = await real.getCount(consulta)
    guardarCopia(chave, { colecao: info.colecao, grupo: info.grupo, count: resultado.data().count })
    return resultado
  }

  /*
   * Depois de gravar: atualiza a cópia do documento e da lista da coleção (sem ler de novo).
   * dados null = excluído; dados undefined = não dá para saber o resultado (descarta a cópia).
   */
  async function aposGravar(caminho, dados, { mesclarDados = false } = {}) {
    const colecao = pai(caminho)
    const grupo = ultimaColecao(caminho)
    const lista = await lerCopia(`col:${colecao}`)
    let final = dados
    if (dados && mesclarDados) {
      // estado atual: cópia do documento ou, se a coleção inteira tem cópia, o item dela
      const copiaDoc = await lerCopia(`doc:${caminho}`)
      const naLista = lista?.docs.find((d) => d.caminho === caminho)
      if (copiaDoc) final = copiaDoc.existe ? mesclar(copiaDoc.dados, dados) : clonar(dados)
      else if (lista) final = naLista ? mesclar(naLista.dados, dados) : clonar(dados)
      else final = undefined // sem saber o resto do documento: descarta e relê na próxima vez
    }
    if (final === undefined) await apagarCopia(`doc:${caminho}`)
    else await guardarCopia(`doc:${caminho}`, { caminho, id: caminho.split('/').pop(), existe: final !== null, dados: final ? clonar(final) : null })

    if (lista) {
      if (final === undefined) await apagarCopia(`col:${colecao}`)
      else {
        const docs = lista.docs.filter((d) => d.caminho !== caminho)
        if (final !== null) docs.push({ caminho, id: caminho.split('/').pop(), dados: clonar(final) })
        await guardarCopia(`col:${colecao}`, { ...lista, docs })
      }
    }
    // consultas filtradas e contagens da coleção (ou do grupo) ficam desatualizadas
    await apagarCopiasSe((c) => (c.startsWith('q:') || c.startsWith('n:'))
      && (c.includes(`"p":${JSON.stringify(colecao)}`) || c.includes(`"g":${JSON.stringify(grupo)}`)))
  }

  const comoDados = (dados) => (temValorEspecial(dados) ? undefined : dados)

  async function setDoc(ref, dados, opcoes) {
    const r = await real.setDoc(ref, dados, opcoes)
    await aposGravar(ref.path, comoDados(dados), { mesclarDados: Boolean(opcoes?.merge || opcoes?.mergeFields) })
    return r
  }
  async function updateDoc(ref, ...args) {
    const r = await real.updateDoc(ref, ...args)
    await aposGravar(ref.path, undefined) // caminhos com ponto: mais seguro reler
    return r
  }
  async function deleteDoc(ref) {
    const r = await real.deleteDoc(ref)
    await aposGravar(ref.path, null)
    return r
  }
  async function addDoc(colecaoRef, dados) {
    const ref = await real.addDoc(colecaoRef, dados)
    await aposGravar(ref.path, comoDados(dados))
    return ref
  }
  function writeBatch(banco) {
    const lote = real.writeBatch(banco)
    const operacoes = []
    const envolvido = {
      set(ref, dados, opcoes) { lote.set(ref, dados, opcoes); operacoes.push([ref.path, comoDados(dados), Boolean(opcoes?.merge || opcoes?.mergeFields)]); return envolvido },
      update(ref, ...args) { lote.update(ref, ...args); operacoes.push([ref.path, undefined, false]); return envolvido },
      delete(ref) { lote.delete(ref); operacoes.push([ref.path, null, false]); return envolvido },
      async commit() {
        await lote.commit()
        for (const [caminho, dados, mesclarDados] of operacoes) await aposGravar(caminho, dados, { mesclarDados })
      },
    }
    return envolvido
  }

  return { ...real, getDoc, getDocs, getCount, setDoc, updateDoc, deleteDoc, addDoc, writeBatch }
}
