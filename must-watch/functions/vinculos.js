/*
 * Coleção vinculos/: um documento por "dublador X dublou o ator Y na obra Z".
 *
 *   vinculos/{obra|ator|dublador} → {
 *     obraChave, tipo, obraId, titulo, poster, ano,
 *     atorId, atorNome, atorFoto, personagem, observacao,
 *     dubladorId, dubladorNome, dubladorFoto,
 *     estudio, estudios: [slug], estudiosNomes: [nome],
 *     temporadas, origem, atualizadoEm
 *   }
 *
 * É um ESPELHO de dubladores/{id}.obras, mantido pela função espelharVinculos a cada
 * gravação de um dublador (qualquer caminho: importação, edição, transferência, exclusão,
 * scripts). O app nunca grava aqui. Consultas: página do estúdio
 * (where estudios array-contains slug, orderBy ano) e do dublador (where dubladorId).
 *
 * As funções puras ficam exportadas para o script de migração e os testes.
 */

// mesmas regras do app (src/services/firebase/estudios.js): nome limpo e slug
function limparNomeEstudio(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split('|')[0]
    .replace(/[[\]{}]/g, '')
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')
    .replace(/\s+/g, ' ').trim()
    .slice(0, 120)
  if (!limpo || limpo.startsWith('?') || limpo.normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}
const slugEstudio = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

// id do documento: "filme:603|6384|mw-fulano" (sem "/", que o Firestore não aceita)
const idVinculo = (chaveIndice, dubladorId) => `${chaveIndice}|${dubladorId}`.replace(/\//g, '_').slice(0, 700)

// nomes de estúdio da entrada: principal + por temporada (strings ou { nome })
function nomesEstudios(entrada) {
  const brutos = [entrada?.estudio, ...(Array.isArray(entrada?.estudios) ? entrada.estudios : [])]
    .map((e) => (e && typeof e === 'object' ? e.nome : e))
  const nomes = []
  for (const n of brutos.map(limparNomeEstudio).filter(Boolean)) if (!nomes.includes(n)) nomes.push(n)
  return nomes
}

const numeroOuNulo = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

// documento do vínculo a partir de uma entrada de dubladores/{id}.obras (null se inválida)
function vinculoDe(dubladorId, dublador, chaveIndice, entrada) {
  if (!entrada || typeof entrada !== 'object' || !entrada.chave) return null
  const nomes = nomesEstudios(entrada)
  const ano = entrada.ano ? String(entrada.ano).slice(0, 4) : null
  return {
    obraChave: String(entrada.chave),
    tipo: entrada.tipo === 'serie' ? 'serie' : 'filme',
    obraId: numeroOuNulo(entrada.id),
    titulo: entrada.titulo ? String(entrada.titulo).slice(0, 200) : null,
    poster: entrada.poster || null,
    ano,
    atorId: numeroOuNulo(entrada.atorId) ?? (entrada.atorId ? String(entrada.atorId) : null),
    atorNome: entrada.atorNome || null,
    atorFoto: entrada.atorFoto || null,
    personagem: entrada.personagem || null,
    observacao: entrada.observacao || null,
    dubladorId: String(dubladorId),
    dubladorNome: String(dublador?.nome || '').slice(0, 120) || null,
    dubladorFoto: entrada.dubladorFoto || dublador?.foto || null,
    estudio: nomes[0] || null,
    estudios: [...new Set(nomes.map(slugEstudio).filter(Boolean))],
    estudiosNomes: nomes,
    temporadas: Array.isArray(entrada.temporadas) ? entrada.temporadas : [],
    origem: entrada.origem || null,
    atualizadoEm: Number(entrada.atualizadoEm) || Date.now(),
  }
}

// todos os vínculos de um documento de dublador: [{ id, dados }]
function vinculosDoDublador(dubladorId, dublador) {
  const obras = dublador?.obras && typeof dublador.obras === 'object' ? dublador.obras : {}
  const lista = []
  for (const [chaveIndice, entrada] of Object.entries(obras)) {
    const dados = vinculoDe(dubladorId, dublador, chaveIndice, entrada)
    if (dados) lista.push({ id: idVinculo(chaveIndice, dubladorId), dados })
  }
  return lista
}

/*
 * O que mudou entre duas versões do documento do dublador:
 *   { gravar: [{ id, dados }], apagar: [id] }
 * Grava só entradas novas ou alteradas; se o nome/foto do dublador mudou, regrava todas.
 * Apaga as entradas que saíram (ou o dublador inteiro).
 */
function mudancasDeVinculos(dubladorId, antes, depois) {
  const obrasAntes = antes?.obras && typeof antes.obras === 'object' ? antes.obras : {}
  const obrasDepois = depois?.obras && typeof depois.obras === 'object' ? depois.obras : {}
  // nome e foto do dublador vão em cada vínculo: se mudaram, regrava todos
  const perfilMudou = String(antes?.nome || '') !== String(depois?.nome || '')
    || String(antes?.foto || '') !== String(depois?.foto || '')
  const gravar = []
  for (const [chaveIndice, entrada] of Object.entries(obrasDepois)) {
    const igual = !perfilMudou &&JSON.stringify(obrasAntes[chaveIndice] ?? null) === JSON.stringify(entrada)
    if (igual) continue
    const dados = vinculoDe(dubladorId, depois, chaveIndice, entrada)
    if (dados) gravar.push({ id: idVinculo(chaveIndice, dubladorId), dados })
  }
  const apagar = Object.keys(obrasAntes)
    .filter((chaveIndice) => !(chaveIndice in obrasDepois))
    .map((chaveIndice) => idVinculo(chaveIndice, dubladorId))
  return { gravar, apagar }
}

// grava/apaga em lote (BulkWriter: paraleliza e repete o que falhar)
async function aplicarMudancas(db, { gravar = [], apagar = [] }) {
  if (!gravar.length && !apagar.length) return { gravados: 0, apagados: 0 }
  const escritor = db.bulkWriter()
  for (const { id, dados } of gravar) escritor.set(db.collection('vinculos').doc(id), dados)
  for (const id of apagar) escritor.delete(db.collection('vinculos').doc(id))
  await escritor.close()
  return { gravados: gravar.length, apagados: apagar.length }
}

// registra a função no index.js: espelha dubladores/{id} → vinculos/
function registrar(exports, { db, REGION_OPTIONS }) {
  const { onDocumentWritten } = require('firebase-functions/v2/firestore')
  const { logger } = require('firebase-functions')
  exports.espelharVinculos = onDocumentWritten({ ...REGION_OPTIONS, document: 'dubladores/{dubladorId}' }, async (event) => {
    const antes = event.data?.before?.exists ? event.data.before.data() : null
    const depois = event.data?.after?.exists ? event.data.after.data() : null
    const mudancas = mudancasDeVinculos(event.params.dubladorId, antes, depois)
    const r = await aplicarMudancas(db, mudancas)
    if (r.gravados || r.apagados) logger.info(`vinculos de ${event.params.dubladorId}: ${r.gravados} gravados, ${r.apagados} apagados`)
  })
}

module.exports = {
  limparNomeEstudio, slugEstudio, idVinculo, nomesEstudios,
  vinculoDe, vinculosDoDublador, mudancasDeVinculos, aplicarMudancas, registrar,
}
