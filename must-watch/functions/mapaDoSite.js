/*
 * O sitemap.xml para o Google (Search Console → Sitemaps → "sitemap.xml"). As regras ficam em
 * src/utils/mapaDoSite.js (empacotadas em gerado/dublagem.cjs); aqui só as leituras e o HTTP.
 * O Hosting manda /sitemap*.xml para cá (firebase.json). Cache de CDN de um dia: cada arquivo
 * roda uma vez por dia, com 1 a 3 leituras dos índices (ou do catálogo das coleções) — nunca uma
 * coleção inteira.
 */
const {
  urlset, indiceDeMapas, caminhosDosTitulos, caminhosDasPessoas, caminhosDasColecoes, caminhosDosPersonagens, caminhosDosEstudios, arquivosDoMapa, arquivoDoCaminho,
  parteDaLista, PAGINAS_FIXAS, idParteBusca,
} = require('./gerado/dublagem.cjs')
const { comCompactacao } = require('./compactar')

async function lerIndice(db, id) {
  const s = await db.collection('indices').doc(id).get()
  return s.exists ? s.data() : null
}

/* as partes do índice da busca (a principal diz quantas são) */
async function docsDaBusca(db) {
  const principal = await lerIndice(db, idParteBusca(0))
  const total = Math.max(1, Number(principal?.partes) || 1)
  const extras = await Promise.all(Array.from({ length: total - 1 }, (_, i) => lerIndice(db, idParteBusca(i + 1))))
  return [principal, ...extras]
}

/* o XML de um arquivo do mapa, ou null (arquivo que não existe) */
async function xmlDoArquivo(db, arquivo) {
  if (arquivo.tipo === 'paginas') return urlset(PAGINAS_FIXAS)
  // as coleções do Must Watch e as franquias do catálogo (1 leitura: colecoes/catalogo)
  if (arquivo.tipo === 'colecoes') {
    const s = await db.collection('colecoes').doc('catalogo').get()
    return urlset(caminhosDasColecoes(s.exists ? s.data() : null))
  }
  // os personagens marcantes (1 leitura: indices/mapaPersonagens, da rotina de domingo)
  if (arquivo.tipo === 'personagens') return urlset(caminhosDosPersonagens(await lerIndice(db, 'mapaPersonagens')))
  if (arquivo.tipo === 'titulos') {
    const lista = caminhosDosTitulos(await lerIndice(db, 'obrasDubladas'))
    const parte = parteDaLista(lista, arquivo.parte)
    return parte.length || arquivo.parte === 1 ? urlset(parte) : null
  }
  // os estúdios do cadastro com 3+ títulos (1 leitura: indices/estudios)
  if (arquivo.tipo === 'estudios') return urlset(caminhosDosEstudios(await lerIndice(db, 'estudios')))
  const { vozes } = caminhosDasPessoas(await docsDaBusca(db))
  if (arquivo.tipo === 'vozes') {
    const parte = parteDaLista(vozes, arquivo.parte)
    return parte.length || arquivo.parte === 1 ? urlset(parte) : null
  }
  // o índice: quantos arquivos de cada tipo
  const titulos = caminhosDosTitulos(await lerIndice(db, 'obrasDubladas'))
  return indiceDeMapas(arquivosDoMapa({ titulos: titulos.length, vozes: vozes.length }))
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onRequest } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')

  exports.mapaDoSite = onRequest({ ...REGION_OPTIONS, memory: '256MiB', timeoutSeconds: 30, maxInstances: 2 }, async (req, res) => {
    comCompactacao(req, res)
    const arquivo = arquivoDoCaminho(req.path)
    if (!arquivo) return res.status(404).send('')
    try {
      const xml = await xmlDoArquivo(db, arquivo)
      if (!xml) return res.status(404).send('')
      res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400')
      res.set('Content-Type', 'application/xml; charset=utf-8')
      return res.status(200).send(xml)
    } catch (erro) {
      logger.error(`Mapa do site: ${req.path} (${erro.message})`)
      // sem cache: o Google tenta de novo e não guarda um mapa vazio
      res.set('Cache-Control', 'no-store')
      return res.status(503).send('')
    }
  })
}

module.exports = { registrar, xmlDoArquivo }
