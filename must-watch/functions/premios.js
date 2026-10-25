/*
 * Indicados e vencedores das premiações (tela /premios): GET /api/premios/<premio>/<ano>
 *   /api/premios/oscar/2026 → { premio, ano, numero, fonte, em, categorias: [{ chave, indicados: [{ o, p?, v? }] }], obras }
 *
 * De onde vem (as regras de leitura ficam em src/utils/premiacoes.js, empacotadas em gerado/dublagem.cjs):
 *   1. a página da cerimônia na Wikipédia em inglês (uma consulta: o texto da página)
 *   2. o item do Wikidata de cada obra (as páginas dos filmes, de 50 em 50) e o código do TMDB
 *      dele (uma consulta SPARQL para a edição inteira)
 *   3. o TMDB de cada obra, em português, com "onde assistir" no Brasil e o elenco/equipe (a foto de
 *      quem foi indicado por atuação ou direção), numa chamada só por obra (a mesma chave do app)
 *
 * ─── Por que não custa ────────────────────────────────────────────────────────
 * Nada no Firestore. A resposta sai com cache para o CDN do Hosting (30 dias para as edições
 * antigas, que não mudam; 1 dia para as do ano, que ainda ganham vencedores e streamings): a
 * função acorda uma vez por edição nesse prazo, e o resto das pessoas é atendido pela borda.
 * Na instância, um cache na memória evita refazer a mesma edição em pedidos seguidos.
 * Edição que ainda não aconteceu (sem página ou sem categorias): 404 com 1 dia de cache.
 */
const { comCompactacao } = require('./compactar')

const WIKI = 'https://en.wikipedia.org/w/api.php'
const SPARQL = 'https://query.wikidata.org/sparql'
const TMDB = 'https://api.themoviedb.org/3'
// a Wikipédia e o Wikidata pedem um User-Agent que diga quem é e como falar com quem pede
const USER_AGENT = 'MustWatch/1.0 (+https://mustwatch.com.br; contato@mustwatch.com.br)'
const DIA = 24 * 60 * 60
const AO_MESMO_TEMPO = 8
const MAX_MEMORIA = 60

let regras = null
const carregarRegras = () => (regras ||= require('./gerado/dublagem.cjs'))

async function json(url, opcoes = {}) {
  const r = await fetch(url, { ...opcoes, headers: { 'user-agent': USER_AGENT, accept: 'application/json', ...(opcoes.headers || {}) } })
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`)
  return r.json()
}

/* o texto (wikitext) da página da edição, seguindo redirecionamentos → string | null */
async function textoDaPagina(titulo) {
  const u = new URL(WIKI)
  Object.entries({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', format: 'json', formatversion: '2', redirects: '1', titles: titulo })
    .forEach(([k, v]) => u.searchParams.set(k, v))
  const d = await json(u)
  const pagina = d?.query?.pages?.[0]
  return pagina?.missing ? null : pagina?.revisions?.[0]?.slots?.main?.content || null
}

/* as páginas das obras → Map(título → Qxxx), de 50 em 50, seguindo redirecionamentos */
async function itensDoWikidata(titulos) {
  const qids = new Map()
  for (let i = 0; i < titulos.length; i += 50) {
    const parte = titulos.slice(i, i + 50)
    const u = new URL(WIKI)
    Object.entries({ action: 'query', prop: 'pageprops', ppprop: 'wikibase_item', redirects: '1', format: 'json', formatversion: '2', titles: parte.join('|') })
      .forEach(([k, v]) => u.searchParams.set(k, v))
    const d = await json(u)
    const para = new Map([...(d?.query?.normalized || []), ...(d?.query?.redirects || [])].map((r) => [r.from, r.to]))
    const porTitulo = new Map((d?.query?.pages || []).map((p) => [p.title, p.pageprops?.wikibase_item || null]))
    for (const t of parte) {
      let alvo = t
      for (let n = 0; n < 3 && para.has(alvo); n++) alvo = para.get(alvo)
      if (porTitulo.get(alvo)) qids.set(t, porTitulo.get(alvo))
    }
  }
  return qids
}

/* Qxxx → { filme, serie } (os códigos do TMDB no Wikidata: P4947 filme, P4983 série) */
async function codigosDoTmdb(qids) {
  const codigos = new Map()
  const lista = [...new Set(qids)].filter((q) => /^Q\d+$/.test(q))
  for (let i = 0; i < lista.length; i += 200) {
    const valores = lista.slice(i, i + 200).map((q) => `wd:${q}`).join(' ')
    const consulta = `SELECT ?i ?f ?s WHERE { VALUES ?i { ${valores} } OPTIONAL { ?i wdt:P4947 ?f } OPTIONAL { ?i wdt:P4983 ?s } }`
    const d = await json(`${SPARQL}?format=json&query=${encodeURIComponent(consulta)}`, { headers: { accept: 'application/sparql-results+json' } })
    for (const b of d?.results?.bindings || []) {
      const q = String(b.i?.value || '').split('/').pop()
      const atual = codigos.get(q) || {}
      codigos.set(q, { filme: atual.filme || Number(b.f?.value) || null, serie: atual.serie || Number(b.s?.value) || null })
    }
  }
  return codigos
}

/* roda `fazer` em cada item, `limite` de cada vez */
async function emLotes(itens, limite, fazer) {
  const saida = new Array(itens.length)
  let proximo = 0
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proximo < itens.length) {
      const i = proximo++
      saida[i] = await fazer(itens[i]).catch(() => null)
    }
  }))
  return saida
}

/* a edição pronta, ou null quando ainda não há página/categorias */
async function montar(premio, ano, chaveTmdb) {
  const { lerEdicao, obrasDaEdicao, montarEdicao, obraDoTmdb, fotoDaPessoa, categoriaDe } = carregarRegras()
  const pagina = premio.pagina(ano)
  const texto = await textoDaPagina(pagina)
  if (!texto) return null
  const categorias = lerEdicao(texto, premio)
  if (!categorias.length) return null

  // o tipo que cada obra deve ter (a categoria diz: série no Emmy, filme no Oscar)
  const midiaDe = new Map()
  for (const c of categorias) {
    const midia = categoriaDe(premio, c.chave)?.midia || 'filme'
    for (const i of c.indicados) if (i.obra && !midiaDe.has(i.obra)) midiaDe.set(i.obra, midia)
  }
  const titulos = obrasDaEdicao(categorias)
  const qids = await itensDoWikidata(titulos)
  const codigos = await codigosDoTmdb([...qids.values()])

  const pedidos = new Map() // chave → { tipo, id }
  const escolha = new Map() // título da página → chave
  for (const t of titulos) {
    const c = codigos.get(qids.get(t))
    if (!c) continue
    const preferida = midiaDe.get(t) === 'serie' ? ['serie', 'filme'] : ['filme', 'serie']
    const tipo = preferida.find((x) => c[x])
    if (!tipo) continue
    const chave = `${tipo}:${c[tipo]}`
    pedidos.set(chave, { tipo, id: c[tipo] })
    escolha.set(t, chave)
  }

  const lista = [...pedidos.values()]
  // o elenco/equipe vem na mesma chamada (a foto de quem foi indicado por atuação ou direção);
  // da resposta fica só nome e foto de cada um, o resto é descartado na hora
  const so = (lista = []) => lista.filter((g) => g?.profile_path).map(({ name, original_name: original, profile_path: foto }) => ({ name, original_name: original, profile_path: foto }))
  const respostas = await emLotes(lista, AO_MESMO_TEMPO, ({ tipo, id }) =>
    json(`${TMDB}/${tipo === 'serie' ? 'tv' : 'movie'}/${id}?api_key=${chaveTmdb}&language=pt-BR&append_to_response=watch/providers,${tipo === 'serie' ? 'aggregate_credits' : 'credits'}`)
      .then((d) => ({
        obra: obraDoTmdb(d, tipo),
        creditos: { credits: { cast: so(d.credits?.cast || d.aggregate_credits?.cast), crew: so((d.credits || d.aggregate_credits)?.crew) } },
      })))
  const porChave = new Map(lista.map((p, i) => [`${p.tipo}:${p.id}`, respostas[i]]))
  const daObra = (titulo) => porChave.get(escolha.get(titulo)) || null
  return montarEdicao({ premio, ano, categorias, pagina }, (titulo) => daObra(titulo)?.obra || null, Date.now(),
    (titulo, pessoa) => fotoDaPessoa(daObra(titulo)?.creditos, pessoa))
}

function registrar(exports, { REGION_OPTIONS }) {
  const { onRequest } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app

  const memoria = new Map() // "oscar/2026" → { quando, corpo }

  exports.premios = onRequest({
    ...REGION_OPTIONS,
    secrets: [TMDB_KEY],
    memory: '256MiB',
    timeoutSeconds: 60,
    maxInstances: 5,
  }, async (req, res) => {
    comCompactacao(req, res)
    res.set('Content-Type', 'application/json; charset=utf-8')
    const { premioDe, PRIMEIRO_ANO } = carregarRegras()
    const [, idPremio, textoAno] = /^\/api\/premios\/([a-z]+)\/(\d{4})\/?$/.exec(req.path) || []
    const premio = premioDe(idPremio)
    const ano = Number(textoAno)
    const atual = new Date().getFullYear()
    if (req.method !== 'GET' || !premio || !(ano >= PRIMEIRO_ANO && ano <= atual)) {
      res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400')
      res.status(404).send('{"erro":"edição desconhecida"}')
      return
    }
    // a do ano (e a do ano passado, no começo do ano) ainda muda: vencedores, streamings
    const recente = ano >= atual - 1
    const chave = `${premio.id}/${ano}`
    try {
      const guardada = memoria.get(chave)
      let corpo = guardada && Date.now() - guardada.quando < (recente ? 6 : 72) * 3600 * 1000 ? guardada.corpo : null
      if (!corpo) {
        const edicao = await montar(premio, ano, TMDB_KEY.value())
        if (!edicao) {
          res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400')
          res.status(404).send('{"erro":"edição ainda sem indicados"}')
          return
        }
        corpo = JSON.stringify(edicao)
        if (memoria.size >= MAX_MEMORIA) memoria.delete(memoria.keys().next().value)
        memoria.set(chave, { quando: Date.now(), corpo })
      }
      res.set('Cache-Control', recente ? `public, max-age=3600, s-maxage=${DIA}` : `public, max-age=${DIA}, s-maxage=${30 * DIA}`)
      res.status(200).send(corpo)
    } catch (erro) {
      logger.error('[premios] falha ao montar a edição', { chave, erro: erro?.message })
      res.set('Cache-Control', 'no-store')
      res.status(502).send('{"erro":"não foi possível montar agora"}')
    }
  })
}

module.exports = { registrar, montar, textoDaPagina, itensDoWikidata, codigosDoTmdb, emLotes }
