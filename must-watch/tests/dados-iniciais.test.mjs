/* Os dados do título no HTML (utils/dadosIniciais.js): o pedido igual ao do app, a mesma chave
   do cache, a resposta enxuta e o <script> seguro; e a função do servidor mandando tudo. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { chaveTmdb, dublagemParaHtml, enxugarDetalhes, pedidoDetalhesTmdb, scriptDadosIniciais } from '@/utils/dadosIniciais'

const require = createRequire(import.meta.url)

test('pedido e chave: os mesmos do app (a chave é o endereço sem a api_key, como o cliente montava)', () => {
  const p = pedidoDetalhesTmdb('serie', 96677)
  assert.equal(p.caminho, 'tv/96677')
  assert.match(p.params.append_to_response, /aggregate_credits/)
  assert.equal(pedidoDetalhesTmdb('filme', 603).caminho, 'movie/603')
  // o jeito antigo do cliente: api_key, language e os parâmetros; depois tira a api_key
  const antigo = new URL('https://api.themoviedb.org/3/movie/603')
  antigo.searchParams.set('api_key', 'segredo')
  antigo.searchParams.set('language', 'pt-BR')
  for (const [k, v] of Object.entries(pedidoDetalhesTmdb('filme', 603).params)) antigo.searchParams.set(k, v)
  antigo.searchParams.delete('api_key')
  assert.equal(chaveTmdb('movie/603', pedidoDetalhesTmdb('filme', 603).params), antigo.toString())
})

test('enxugar: fica o que a página usa; sai o peso', () => {
  const cena = (i, extra = {}) => ({ file_path: `/c${i}.jpg`, iso_639_1: null, width: 1920, aspect_ratio: 1.778, vote_average: i, vote_count: 1, ...extra })
  const d = {
    id: 1, title: 'X', overview: 'Y',
    images: {
      backdrops: [...Array.from({ length: 30 }, (_, i) => cena(i)), cena(99, { iso_639_1: 'en' }), cena(98, { width: 800 }), cena(97, { aspect_ratio: 1.5 })],
      logos: [{ file_path: '/en.png', iso_639_1: 'en', vote_average: 9 }, { file_path: '/pt.png', iso_639_1: 'pt', vote_average: 1 }],
      posters: Array.from({ length: 50 }, (_, i) => ({ file_path: `/p${i}.jpg` })),
    },
    credits: {
      cast: Array.from({ length: 300 }, (_, i) => ({ id: i, name: `A${i}`, character: `P${i}`, profile_path: null, order: i, adult: false, credit_id: 'x', cast_id: 9 })),
      crew: [{ id: 1, name: 'D', job: 'Director', department: 'Directing', credit_id: 'x' }, { id: 2, name: 'S', job: 'Sound Mixer', department: 'Sound' }, { id: 3, name: 'W', job: 'Screenplay', department: 'Writing' }],
    },
    release_dates: { results: [{ iso_3166_1: 'BR', release_dates: [] }, { iso_3166_1: 'FR', release_dates: [] }] },
    'watch/providers': { results: { BR: { flatrate: [] }, US: { flatrate: [] }, JP: { flatrate: [] } } },
  }
  const e = enxugarDetalhes(d)
  assert.equal(e.images.backdrops.length, 12)
  assert.equal(e.images.backdrops[0].file_path, '/c29.jpg') // as mais votadas, só as boas
  assert.ok(e.images.backdrops.every((b) => !b.iso_639_1 && b.width >= 1280))
  assert.equal(e.images.logos[0].file_path, '/pt.png')
  assert.deepEqual(e.images.posters, [])
  assert.equal(e.credits.cast.length, 200)
  assert.deepEqual(Object.keys(e.credits.cast[0]).sort(), ['character', 'id', 'name', 'order', 'profile_path'])
  assert.deepEqual(e.credits.crew.map((p) => p.name), ['D', 'W'])
  assert.deepEqual(e.release_dates.results.map((r) => r.iso_3166_1), ['BR'])
  assert.deepEqual(Object.keys(e['watch/providers'].results), ['BR', 'US'])
  assert.equal(e.overview, 'Y')
  assert.ok(JSON.stringify(e).length < JSON.stringify(d).length / 2)
  // série: os papéis e os episódios do crédito agregado ficam
  const s = enxugarDetalhes({ aggregate_credits: { cast: [{ id: 1, name: 'A', roles: [{ character: 'Z', episode_count: 3, credit_id: 'x' }], total_episode_count: 3 }], crew: [{ id: 2, name: 'C', jobs: [{ job: 'Writer', episode_count: 2 }] }] } })
  assert.deepEqual(s.aggregate_credits.cast[0].roles, [{ character: 'Z', episode_count: 3 }])
  assert.equal(s.aggregate_credits.crew.length, 1)
})

test('script: JSON seguro dentro do HTML; dublagem só com os campos da página', () => {
  const html = scriptDadosIniciais({ tmdb: { k: { overview: '</script><b>' } }, dublagens: { 'filme:1': null }, em: 5 })
  assert.match(html, /^<script type="application\/json" id="dados-iniciais">/)
  assert.ok(!html.slice(10, -9).includes('</script>'))
  assert.deepEqual(JSON.parse(html.replace(/^<script[^>]*>|<\/script>$/g, '')), { em: 5, tmdb: { k: { overview: '</script><b>' } }, dublagens: { 'filme:1': null } })
  assert.deepEqual(dublagemParaHtml({ chave: 'filme:1', atores: {}, escolhas: { a: 1 }, ficha: null }), { chave: 'filme:1', atores: {}, ficha: null })
  assert.equal(dublagemParaHtml(null), null)
})

test('servidor: a página do título leva a resposta do TMDB (com o mesmo pedido do app) e a dublagem', async () => {
  const { dadosDaRota, montarTags, injetarTags } = require('../functions/previaLink.js')
  const pedidos = []
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async (url) => {
    pedidos.push(String(url))
    return { ok: true, json: async () => ({ title: 'Duna', release_date: '2021-09-15', overview: 'Paul.', backdrop_path: '/b.jpg', credits: { cast: [{ id: 1, name: 'T' }], crew: [] }, images: { backdrops: [], logos: [], posters: [{}] } }) }
  }
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ chave: 'filme:438631', atores: { 1: { lista: [{ nome: 'V' }] } }, escolhas: { x: 1 } }) }) }) }) }
  try {
    const dados = await dadosDaRota({ tipo: 'titulo', midia: 'filme', id: 438631 }, { chaveTmdb: 'k', db })
    assert.match(pedidos[0], /append_to_response=credits%2Crelease_dates%2Cwatch%2Fproviders/)
    const html = injetarTags('<html><head></head><body><div id="app"></div></body></html>', montarTags({ ...dados, url: 'https://mustwatch.com.br/titulo/filme/438631' }))
    const json = JSON.parse(html.match(/<script type="application\/json" id="dados-iniciais">(.*?)<\/script>\n<\/body>/)[1])
    const [chave] = Object.keys(json.tmdb)
    assert.match(chave, /^https:\/\/api\.themoviedb\.org\/3\/movie\/438631\?language=pt-BR&append_to_response=/)
    assert.deepEqual(json.tmdb[chave].images.posters, [])
    assert.deepEqual(json.dublagens['filme:438631'], { chave: 'filme:438631', atores: { 1: { lista: [{ nome: 'V' }] } } })
  } finally {
    globalThis.fetch = fetchOriginal
  }
})
