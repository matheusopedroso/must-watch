/*
 * A foto de cada dublador SÓ DO APP (id "mw-…") nas obras dele (passo 1d da rotina semanal,
 * functions/rotina.js).
 *
 * A foto dessas pessoas mora no complemento (pessoas/{mw-…}.foto: a enviada pelo admin ou a
 * cópia da wiki no Storage). A obra guarda uma cópia em atores[ator].lista[i].foto, tirada no dia
 * da importação — muitas vezes antes de a foto existir, ou ainda o link da wiki. Sem ela, o cartão
 * de "Dubladores desta obra" abria com as iniciais e só trocava pela foto depois de ler o
 * complemento (uma ida a mais ao banco, ~1 s): o "frame" que aparecia por um segundo.
 * Este passo traz a foto do complemento para a obra e para o índice do dublador
 * (dubladores/{mw-…}.foto, a tela Dubladores): a página já abre com a foto — inclusive no HTML do
 * servidor, que leva a dublagem embutida.
 *
 * Leituras: só os complementos das pessoas do app (uma consulta pelo começo do id); obras e índice
 * são os documentos que a rotina já leu. Grava só a lista do ator que mudou.
 * Testes em tests/fotos-nas-dublagens.test.mjs.
 */
const { chaveDoDublador } = require('./indices')

const PREFIXO = 'mw-'
const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}
const fotoValida = (f) => (typeof f === 'string' && /^https:\/\/\S{1,290}$/.test(f.trim()) ? f.trim() : null)

/* os complementos das pessoas do app com foto → Map(id → foto) */
async function lerFotosLocais(db) {
  const { FieldPath } = require('firebase-admin/firestore')
  const snap = await db.collection('pessoas')
    .where(FieldPath.documentId(), '>=', PREFIXO)
    .where(FieldPath.documentId(), '<', `${PREFIXO}`)
    .select('foto')
    .get()
  const fotos = new Map()
  for (const d of snap.docs) {
    const foto = fotoValida(d.get('foto'))
    if (foto) fotos.set(d.id, foto)
  }
  return { fotos, leituras: snap.size }
}

/*
 * As listas de ator (obra) e os índices de dublador com outra foto.
 *   → { obras: [{ docId, atorId, lista }], indices: [{ id, foto }] }
 */
function correcoesDeFotos(docsDublagens = [], docsDubladores = [], fotos = new Map()) {
  const obras = []
  for (const doc of docsDublagens) {
    const dados = dadosDe(doc)
    for (const [atorId, valor] of Object.entries(dados.atores || {})) {
      const lista = Array.isArray(valor?.lista) ? valor.lista : null
      if (!lista) continue
      let mudou = false
      const nova = lista.map((d) => {
        const id = chaveDoDublador(d)
        const foto = id && id.startsWith(PREFIXO) ? fotos.get(id) : null
        if (!foto || d?.foto === foto) return d
        mudou = true
        return { ...d, foto }
      })
      if (mudou) obras.push({ docId: doc.id, atorId, lista: nova })
    }
  }
  const indices = []
  for (const doc of docsDubladores) {
    if (!String(doc.id).startsWith(PREFIXO)) continue
    const foto = fotos.get(doc.id)
    if (foto && dadosDe(doc).foto !== foto) indices.push({ id: doc.id, foto })
  }
  return { obras, indices }
}

async function gravarFotos(db, { obras = [], indices = [] }) {
  const { FieldPath } = require('firebase-admin/firestore')
  const escritor = db.bulkWriter()
  let falhas = 0
  // uma atualização por obra, com todas as listas que mudaram nela
  const porObra = new Map()
  for (const c of obras) {
    if (!porObra.has(c.docId)) porObra.set(c.docId, [])
    porObra.get(c.docId).push(c)
  }
  for (const [docId, lista] of porObra) {
    const pares = lista.flatMap((c) => [new FieldPath('atores', String(c.atorId), 'lista'), c.lista])
    escritor.update(db.collection('dublagens').doc(docId), ...pares).catch(() => { falhas++ })
  }
  for (const c of indices) escritor.update(db.collection('dubladores').doc(c.id), { foto: c.foto }).catch(() => { falhas++ })
  await escritor.close()
  return { obras: porObra.size, indices: indices.length, falhas }
}

module.exports = { lerFotosLocais, correcoesDeFotos, gravarFotos }
