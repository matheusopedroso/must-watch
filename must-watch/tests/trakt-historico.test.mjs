import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { agruparHistorico, completarComWatched, inicioDaBusca, chaveEpisodio } = require('../functions/traktHistorico.js')

const ms = (iso) => Date.parse(iso)

const filme = (id, titulo, watched_at) => ({
  type: 'movie', watched_at, movie: { title: titulo, year: 2020, ids: { tmdb: id, imdb: `tt${id}` } },
})
const episodio = (serieId, titulo, season, number, watched_at) => ({
  type: 'episode', watched_at,
  show: { title: titulo, year: 2019, ids: { tmdb: serieId, imdb: `tt${serieId}` } },
  episode: { season, number, title: `E${number}` },
})

test('histórico: a data de cada reprodução vira a data do título', () => {
  const r = agruparHistorico([
    filme(1, 'Novo', '2026-10-09T20:00:00.000Z'),
    filme(2, 'Antigo', '2019-03-01T10:00:00.000Z'),
  ])
  assert.equal(r.filmes.get(1).quando, ms('2026-10-09T20:00:00.000Z'))
  assert.equal(r.filmes.get(2).quando, ms('2019-03-01T10:00:00.000Z'))
  assert.equal(r.filmes.get(2).titulo, 'Antigo')
  assert.equal(r.maisRecente, ms('2026-10-09T20:00:00.000Z'), 'a marca para a próxima busca é a reprodução mais nova')
})

test('histórico: rever o mesmo título mantém a vez mais recente', () => {
  // o /sync/history tem UMA ENTRADA POR REPRODUÇÃO, e elas vêm da mais nova para a mais antiga
  const r = agruparHistorico([
    filme(7, 'Revisto', '2026-10-01T12:00:00.000Z'),
    filme(7, 'Revisto', '2021-05-05T12:00:00.000Z'),
  ])
  assert.equal(r.filmes.size, 1)
  assert.equal(r.filmes.get(7).quando, ms('2026-10-01T12:00:00.000Z'))
})

test('histórico: episódio vira chave própria e a série fica com a data do último', () => {
  const r = agruparHistorico([
    episodio(50, 'Série', 2, 8, '2026-10-05T22:00:00.000Z'),
    episodio(50, 'Série', 2, 7, '2026-10-04T22:00:00.000Z'),
    episodio(50, 'Série', 1, 1, '2024-01-01T22:00:00.000Z'),
  ])
  assert.equal(r.episodios.get(chaveEpisodio(50, 2, 8)), ms('2026-10-05T22:00:00.000Z'))
  assert.equal(r.episodios.get(chaveEpisodio(50, 1, 1)), ms('2024-01-01T22:00:00.000Z'))
  assert.equal(r.episodios.size, 3)
  assert.equal(r.series.get(50).quando, ms('2026-10-05T22:00:00.000Z'), 'a série é ordenada pelo episódio mais recente')
})

test('histórico: a ordem por data não depende da ordem em que o Trakt mandou', () => {
  const r = agruparHistorico([
    episodio(10, 'Velha', 1, 1, '2018-02-02T00:00:00.000Z'),
    filme(20, 'Recente', '2026-10-09T00:00:00.000Z'),
    episodio(30, 'Meio', 1, 1, '2023-06-06T00:00:00.000Z'),
  ])
  const porData = [
    ['filme', 20, r.filmes.get(20).quando],
    ['serie', 30, r.series.get(30).quando],
    ['serie', 10, r.series.get(10).quando],
  ]
  const ordenado = [...porData].sort((a, b) => b[2] - a[2])
  assert.deepEqual(ordenado.map((x) => x[1]), [20, 30, 10], 'do mais novo para o mais antigo')
})

test('histórico: entrada sem data ou sem id do TMDB é descartada', () => {
  const r = agruparHistorico([
    { type: 'movie', watched_at: null, movie: { ids: { tmdb: 1 } } },
    { type: 'movie', watched_at: '2026-01-01T00:00:00.000Z', movie: { ids: {} } },
    { type: 'episode', watched_at: '2026-01-01T00:00:00.000Z', show: { ids: { tmdb: 9 } }, episode: { season: 1 } },
    { type: 'season', watched_at: '2026-01-01T00:00:00.000Z' },
  ])
  assert.equal(r.filmes.size, 0)
  assert.equal(r.series.size, 0)
  assert.equal(r.episodios.size, 0)
})

test('histórico: temporada 0 (especiais) conta, episódio 0 não', () => {
  const r = agruparHistorico([
    episodio(5, 'Série', 0, 1, '2026-02-02T00:00:00.000Z'),
    episodio(5, 'Série', 1, 0, '2026-02-03T00:00:00.000Z'),
  ])
  assert.ok(r.episodios.has(chaveEpisodio(5, 0, 1)), 'especial entra')
  assert.equal(r.episodios.size, 1, 'episódio 0 não existe')
})

test('watched: só acrescenta o que o histórico não trouxe, nunca sobrescreve', () => {
  const agrupado = agruparHistorico([filme(1, 'Do histórico', '2026-10-09T20:00:00.000Z')])
  const acrescentados = completarComWatched(agrupado, {
    filmesWatched: [
      { last_watched_at: '2015-01-01T00:00:00.000Z', movie: { title: 'Outro', year: 2015, ids: { tmdb: 1 } } },
      { last_watched_at: '2016-01-01T00:00:00.000Z', movie: { title: 'Só na coleção', year: 2016, ids: { tmdb: 2 } } },
    ],
    seriesWatched: [
      { last_watched_at: '2017-01-01T00:00:00.000Z', show: { title: 'Série da coleção', year: 2017, ids: { tmdb: 3 } } },
    ],
  })
  assert.equal(acrescentados, 2)
  assert.equal(agrupado.filmes.get(1).quando, ms('2026-10-09T20:00:00.000Z'), 'a data do histórico manda')
  assert.equal(agrupado.filmes.get(1).titulo, 'Do histórico')
  assert.equal(agrupado.filmes.get(2).quando, ms('2016-01-01T00:00:00.000Z'))
  assert.equal(agrupado.filmes.get(2).semHistorico, true, 'fica marcado que a data é aproximada')
  assert.equal(agrupado.series.get(3).titulo, 'Série da coleção')
})

test('incremental: a próxima busca começa um segundo antes da última reprodução', () => {
  const marca = ms('2026-10-09T20:00:00.000Z')
  assert.equal(inicioDaBusca(marca), new Date(marca - 1000).toISOString())
  assert.equal(inicioDaBusca(0), null, 'sem marca é carga completa')
  assert.equal(inicioDaBusca(undefined), null)
})

test('filme visto mais de uma vez: guarda todas as reproduções, sem repetir', () => {
  const filme = (watched_at) => ({ type: 'movie', watched_at, movie: { title: 'Interestelar', year: 2014, ids: { tmdb: 157336 } } })
  const { filmes } = agruparHistorico([filme('2026-03-01T22:00:00.000Z'), filme('2024-07-04T01:00:00.000Z'), filme('2026-03-01T22:00:00.000Z'), filme('2025-01-10T20:00:00.000Z')])
  const f = filmes.get(157336)
  assert.equal(f.quando, Date.parse('2026-03-01T22:00:00.000Z'))
  assert.deepEqual(f.reproducoes, ['2024-07-04T01:00:00.000Z', '2025-01-10T20:00:00.000Z', '2026-03-01T22:00:00.000Z'].map(Date.parse))
})

test('juntar reproduções: as gravadas + as da busca nova', () => {
  const { juntarReproducoes } = require('../functions/traktHistorico.js')
  assert.deepEqual(juntarReproducoes([5, 1], [9, 5], null), [1, 5, 9])
  assert.deepEqual(juntarReproducoes(undefined, []), [])
})

test('watched: os episódios da série só da coleção entram (o "Continuar" acha o próximo), sem trocar os do histórico', () => {
  const agrupado = agruparHistorico([
    { type: 'episode', watched_at: '2026-10-01T20:00:00.000Z', show: { title: 'Arquivo X', ids: { tmdb: 4087 } }, episode: { season: 2, number: 7 } },
  ])
  completarComWatched(agrupado, {
    seriesWatched: [
      { last_watched_at: '2020-05-01T00:00:00.000Z', show: { title: 'The Office', year: 2005, ids: { tmdb: 2316 } },
        seasons: [{ number: 1, episodes: [{ number: 1, last_watched_at: '2020-04-01T00:00:00.000Z' }, { number: 2 }] }] },
      { last_watched_at: '2015-01-01T00:00:00.000Z', show: { title: 'Arquivo X', ids: { tmdb: 4087 } },
        seasons: [{ number: 2, episodes: [{ number: 7, last_watched_at: '2015-01-01T00:00:00.000Z' }, { number: 6, last_watched_at: '2015-01-01T00:00:00.000Z' }] }] },
    ],
  })
  assert.equal(agrupado.episodios.get(chaveEpisodio(2316, 1, 1)), ms('2020-04-01T00:00:00.000Z'))
  assert.equal(agrupado.episodios.get(chaveEpisodio(2316, 1, 2)), ms('2020-05-01T00:00:00.000Z'), 'sem data no episódio: a da série')
  assert.equal(agrupado.episodios.get(chaveEpisodio(4087, 2, 7)), ms('2026-10-01T20:00:00.000Z'), 'a data do histórico manda')
  assert.equal(agrupado.episodios.get(chaveEpisodio(4087, 2, 6)), ms('2015-01-01T00:00:00.000Z'), 'o que faltava entra')
  assert.equal(agrupado.series.get(4087).quando, ms('2026-10-01T20:00:00.000Z'), 'a série do histórico não muda')
})
