/* Trakt: itens sem o código do TMDB recuperados pelo do IMDb/TVDB antes de agrupar */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { criarRecuperador } = require('../functions/idsExternos.js')
const { agruparHistorico } = require('../functions/traktHistorico.js')

const respostas = {
  'imdb_id:tt0001': { movie_results: [{ id: 11 }] },
  'imdb_id:tt0002': { movie_results: [] },              // o TMDB não conhece
  'imdb_id:tt0003': { tv_results: [] },
  'tvdb_id:777': { tv_results: [{ id: 33 }] },          // série: o TVDB salva quando o IMDb não acha
}

test('completa ids.tmdb pelo IMDb/TVDB, uma consulta por código, e o agrupamento passa a ver o item', async () => {
  const pedidos = []
  const buscar = async (valor, fonte) => { pedidos.push(`${fonte}:${valor}`); return respostas[`${fonte}:${valor}`] || {} }
  const historico = [
    { type: 'movie', watched_at: '2026-10-01T20:00:00Z', movie: { title: 'Velho', year: 1950, ids: { imdb: 'tt0001' } } },
    { type: 'movie', watched_at: '2026-10-02T20:00:00Z', movie: { title: 'Velho', year: 1950, ids: { imdb: 'tt0001' } } }, // repetido: sem nova consulta
    { type: 'movie', watched_at: '2026-10-03T20:00:00Z', movie: { title: 'Desconhecido', ids: { imdb: 'tt0002' } } },
    { type: 'episode', watched_at: '2026-10-04T20:00:00Z', show: { title: 'Série', ids: { imdb: 'tt0003', tvdb: 777 } }, episode: { season: 1, number: 2 } },
    { type: 'movie', watched_at: '2026-10-05T20:00:00Z', movie: { title: 'Normal', ids: { tmdb: 603, imdb: 'tt0133093' } } }, // já tem: nada
  ]
  const ids = criarRecuperador(buscar)
  await ids.recuperar(historico)
  assert.deepEqual(pedidos, ['imdb_id:tt0001', 'imdb_id:tt0002', 'imdb_id:tt0003', 'tvdb_id:777'])
  assert.deepEqual(ids.resumo(), { recuperados: 2, semCodigo: 1, consultas: 4 })

  const agrupado = agruparHistorico(historico)
  assert.deepEqual([...agrupado.filmes.keys()].sort((a, b) => a - b), [11, 603])
  assert.deepEqual([...agrupado.series.keys()], [33])
  assert.equal(agrupado.episodios.size, 1)
})

test('respeita o limite de consultas e não quebra com erro do TMDB', async () => {
  let n = 0
  const buscar = async () => { n++; throw new Error('429') }
  const lista = Array.from({ length: 5 }, (_, i) => ({ type: 'movie', movie: { ids: { imdb: `tt100${i}` } } }))
  const ids = criarRecuperador(buscar, { limite: 3 })
  await ids.recuperar(lista)
  assert.equal(n, 3)
  assert.deepEqual(ids.resumo(), { recuperados: 0, semCodigo: 5, consultas: 3 })
})
