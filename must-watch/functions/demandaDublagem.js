/*
 * Fila de dublagem → "Pelos testadores" (Admin): os títulos que as pessoas do beta guardam, veem
 * ou acompanham e que ainda não têm dublagem no app — o que vale importar primeiro.
 *
 * Só conta: quantas PESSOAS têm o título (em lista ou no Quero ver, no histórico, acompanhando).
 * Ninguém aparece pelo nome. Lê as listas, o histórico e o acompanhamento de todo mundo (o beta
 * é pequeno) e o índice das obras com voz (indices/obrasDubladas); grava o resultado em
 * indices/demandaDublagem, que a tela lê de novo sem contar de novo.
 *   itens = [[chave, titulo, poster, ano, pessoas, lista, viu, acompanha], …] (mais pedidos primeiro)
 */
const { chaveCurta } = require('./vozes')

const MAX_ITENS = 200
const tipoValido = (t) => (t === 'filme' || t === 'serie' ? t : t === 'temporada' ? 'serie' : null)

/* a chave "filme:603" de um item (lista, histórico ou acompanhamento) */
function chaveDoItem(item) {
  if (!item) return null
  if (item.chave && /^(filme|serie):\d+$/.test(item.chave)) return item.chave
  const tipo = tipoValido(item.tipo)
  const id = Number(item.id)
  return tipo && Number.isInteger(id) && id > 0 ? `${tipo}:${id}` : null
}

/*
 *   listas:          [{ uid, itens: [item] }]          (cada lista, inclusive o Quero ver)
 *   historico:       [{ uid, item }]                   (um documento por título)
 *   acompanhamentos: [{ uid, acompanhando: { chave: item } }]
 *   dubladas:        Set das chaves curtas com voz ("f603")
 */
function contarDemanda({ listas = [], historico = [], acompanhamentos = [], dubladas = new Set() } = {}) {
  const porChave = new Map()
  const marcar = (uid, item, sinal) => {
    const chave = chaveDoItem(item)
    if (!uid || !chave || dubladas.has(chaveCurta(chave))) return
    const atual = porChave.get(chave) || { chave, titulo: '', poster: null, ano: null, pessoas: new Set(), lista: new Set(), viu: new Set(), acompanha: new Set() }
    if (!atual.titulo && item.titulo) atual.titulo = String(item.titulo).slice(0, 200)
    if (!atual.poster && item.poster) atual.poster = item.poster
    if (!atual.ano && item.ano) atual.ano = String(item.ano).slice(0, 4)
    atual.pessoas.add(uid)
    atual[sinal].add(uid)
    porChave.set(chave, atual)
  }
  for (const l of listas) for (const item of l.itens || []) marcar(l.uid, item, 'lista')
  for (const h of historico) if (!h.item?.removido) marcar(h.uid, h.item, 'viu')
  for (const a of acompanhamentos) {
    for (const item of Object.values(a.acompanhando || {})) if (item?.tipo !== 'dublador') marcar(a.uid, item, 'acompanha')
  }
  // mais pessoas primeiro; no empate, quem guardou ou acompanha (quer ver) pesa mais que quem já viu
  const peso = (x) => x.lista.size * 3 + x.acompanha.size * 3 + x.viu.size
  return [...porChave.values()]
    .sort((a, b) => b.pessoas.size - a.pessoas.size || peso(b) - peso(a) || a.titulo.localeCompare(b.titulo))
    .slice(0, MAX_ITENS)
    .map((x) => [x.chave, x.titulo, x.poster, x.ano, x.pessoas.size, x.lista.size, x.viu.size, x.acompanha.size])
}

const lerObrasDubladas = (doc) => new Set(doc?.versao === 1 && typeof doc.obras === 'string' ? doc.obras.split(' ').filter(Boolean) : [])
const uidDe = (snap) => snap.ref.parent.parent?.id || null

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')

  exports.demandaDeDublagem = onCall({ ...REGION_OPTIONS, timeoutSeconds: 120, memory: '512MiB' }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin vê a demanda de dublagem.')
    const [listasSnap, historicoSnap, configSnap, indice] = await Promise.all([
      db.collectionGroup('listas').get(),
      db.collectionGroup('historico').get(),
      db.collectionGroup('configuracoes').get(),
      db.collection('indices').doc('obrasDubladas').get(),
    ])
    const soDeUsuario = (s) => s.ref.parent.parent?.parent?.id === 'usuarios'
    const listas = listasSnap.docs.filter(soDeUsuario).map((s) => ({ uid: uidDe(s), itens: s.data()?.itens || [] }))
    const historico = historicoSnap.docs.filter(soDeUsuario).map((s) => ({ uid: uidDe(s), item: s.data() }))
    const acompanhamentos = configSnap.docs.filter((s) => s.id === 'acompanhamento' && soDeUsuario(s))
      .map((s) => ({ uid: uidDe(s), acompanhando: s.data()?.acompanhando || {} }))
    const itens = contarDemanda({ listas, historico, acompanhamentos, dubladas: lerObrasDubladas(indice.data()) })
    const usuarios = new Set([...listas, ...historico, ...acompanhamentos].map((x) => x.uid)).size
    const doc = {
      versao: 1, atualizadoEm: Date.now(), usuarios,
      leituras: listasSnap.size + historicoSnap.size + configSnap.size + 1,
      itens: JSON.stringify(itens),
    }
    await db.collection('indices').doc('demandaDublagem').set(doc)
    return doc
  })
}

module.exports = { registrar, contarDemanda, chaveDoItem }
