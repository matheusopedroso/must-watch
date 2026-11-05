import { test } from 'node:test'
import assert from 'node:assert/strict'
import { vizinhosDoEpisodio } from '../src/utils/vizinhosEpisodio.js'

const TEMPORADAS = [
  { season_number: 0, episode_count: 3 }, // especiais: de fora
  { season_number: 1, episode_count: 7 },
  { season_number: 2, episode_count: 13 },
  { season_number: 3, episode_count: 0 }, // anunciada, sem episódios: pulada
]

test('dentro da temporada', () => {
  assert.deepEqual(vizinhosDoEpisodio({ temporada: 1, episodio: 3, temporadas: TEMPORADAS }), {
    anterior: { temporada: 1, episodio: 2 }, proximo: { temporada: 1, episodio: 4 },
  })
})

test('atravessa a temporada nos dois sentidos; nas pontas da série, nada', () => {
  assert.deepEqual(vizinhosDoEpisodio({ temporada: 1, episodio: 7, temporadas: TEMPORADAS }).proximo, { temporada: 2, episodio: 1 })
  assert.deepEqual(vizinhosDoEpisodio({ temporada: 2, episodio: 1, temporadas: TEMPORADAS }).anterior, { temporada: 1, episodio: 7 })
  assert.equal(vizinhosDoEpisodio({ temporada: 1, episodio: 1, temporadas: TEMPORADAS }).anterior, null)
  assert.equal(vizinhosDoEpisodio({ temporada: 2, episodio: 13, temporadas: TEMPORADAS }).proximo, null) // a 3 não tem episódios
})

test('sem dados da série: nada', () => {
  assert.deepEqual(vizinhosDoEpisodio({ temporada: 1, episodio: 1 }), { anterior: null, proximo: null })
  assert.deepEqual(vizinhosDoEpisodio({ temporada: 9, episodio: 1, temporadas: TEMPORADAS }), { anterior: null, proximo: null })
})
