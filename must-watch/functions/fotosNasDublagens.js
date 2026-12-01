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
 * Dublador do TMDB SEM foto na obra (o TMDB não tem foto dele) também: se o complemento tiver uma
 * (a enviada pelo admin), ela vai para a obra.
 * Leituras: os complementos das pessoas do app (uma consulta pelo começo do id) e os dos dubladores
 * do TMDB que estão sem foto em alguma obra (getAll); obras e índice são os documentos que a rotina
 * já leu. Grava só a lista do ator que mudou. Também no Admin → Base de dados ("Fotos nas obras",
 * a função fotosNasDublagens, para não esperar o domingo).
 * Testes em tests/fotos-nas-dublagens.test.mjs.
 */
const { chaveDoDublador } = require('./indices')

const PREFIXO = 'mw-'
const dadosDe = (d) => (typeof d.data === 'function' ? d.data() : d.dados) || {}
const ehDaWiki = (f) => typeof f === 'string' && f.startsWith('https://static.wikia.nocookie.net/')
// foto que precisa ser trocada pela do complemento: nenhuma, ou o link da wiki (o navegador bloqueia: CORP)
const semFotoBoa = (f) => !f || ehDaWiki(f)
const fotoValida = (f) => (typeof f === 'string' && /^https:\/\/\S{1,290}$/.test(f.trim()) ? f.trim() : null)

/* os dubladores do TMDB sem foto em alguma obra (os candidatos a usar a foto do complemento) */
function tmdbSemFoto(docsDublagens = []) {
  const ids = new Set()
  for (const doc of docsDublagens) {
    for (const valor of Object.values(dadosDe(doc).atores || {})) {
      for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
        const id = chaveDoDublador(d)
        if (id && !id.startsWith(PREFIXO) && semFotoBoa(d?.foto)) ids.add(id)
      }
    }
  }
  return [...ids]
}

/* os complementos com foto (os do app, todos; os do TMDB, só os sem foto na obra) → Map(id → foto) */
async function lerFotosLocais(db, docsDublagens = [], docsDubladores = []) {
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
  let leituras = snap.size
  const ids = [...new Set([
    ...tmdbSemFoto(docsDublagens),
    // índice de dublador do TMDB ainda com o link da wiki
    ...docsDubladores.filter((d) => !String(d.id).startsWith(PREFIXO) && ehDaWiki(dadosDe(d).foto)).map((d) => String(d.id)),
  ])]
  for (let i = 0; i < ids.length; i += 300) {
    const refs = ids.slice(i, i + 300).map((id) => db.collection('pessoas').doc(id))
    const docs = await db.getAll(...refs, { fieldMask: ['foto'] })
    leituras += docs.length
    for (const d of docs) {
      const foto = d.exists ? fotoValida(d.get('foto')) : null
      if (foto) fotos.set(d.id, foto)
    }
  }
  return { fotos, leituras }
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
        // do app: a foto do complemento é a verdade; do TMDB: só troca a que falta (ou é o link da wiki)
        const foto = !id ? null : id.startsWith(PREFIXO) ? fotos.get(id) : (semFotoBoa(d?.foto) ? fotos.get(id) : null)
        if (!foto || d?.foto === foto) return d
        mudou = true
        return { ...d, foto }
      })
      if (mudou) obras.push({ docId: doc.id, atorId, lista: nova })
    }
  }
  const indices = []
  for (const doc of docsDubladores) {
    const atual = dadosDe(doc).foto
    if (!String(doc.id).startsWith(PREFIXO) && !ehDaWiki(atual)) continue
    const foto = fotos.get(String(doc.id))
    if (foto && atual !== foto) indices.push({ id: doc.id, foto })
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

/* Admin → Base de dados → "Fotos nas obras": o passo 1d na hora, sem esperar o domingo */
function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  exports.fotosNasDublagens = onCall({ ...REGION_OPTIONS, timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
    adminRequired(request)
    const gravar = request.data?.gravar === true
    try {
      const [dubladores, dublagens] = await Promise.all([db.collection('dubladores').get(), db.collection('dublagens').get()])
      const { docsExpandidos, comPartes } = require('./indiceDublador')
      const docsDubladores = docsExpandidos(await comPartes(db, dubladores.docs))
      const { fotos, leituras } = await lerFotosLocais(db, dublagens.docs, docsDubladores)
      const trocas = correcoesDeFotos(dublagens.docs, docsDubladores, fotos)
      const r = gravar ? await gravarFotos(db, trocas) : { falhas: 0 }
      const obras = new Set(trocas.obras.map((c) => c.docId)).size
      return { obras, listas: trocas.obras.length, indices: trocas.indices.length, falhas: r.falhas, leituras: leituras + dubladores.size + dublagens.size, gravou: gravar }
    } catch (erro) {
      throw new HttpsError('internal', erro?.message || String(erro))
    }
  })
}

module.exports = { ehDaWiki, lerFotosLocais, correcoesDeFotos, gravarFotos, registrar }
