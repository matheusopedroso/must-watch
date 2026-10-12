import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agruparEpisodios, jaLancou, maiorProgresso, proximoCandidato } from '../src/utils/proximoEpisodio.js'

test('agrupa os episódios vistos por série (número ou { quando })', () => {
  const grupos = agruparEpisodios({
    'serie:10:s1e1': 100,
    'serie:10:s1e2': { quando: 200 },
    'serie:20:s2e5': 300,
    'filme:99': 1, // não é episódio
  })
  assert.equal(grupos.size, 2)
  assert.deepEqual(grupos.get('serie:10').episodios.map((e) => [e.temporada, e.episodio, e.quando]), [[1, 1, 100], [1, 2, 200]])
  assert.equal(grupos.get('serie:20').id, 20)
})

test('o mais avançado é por temporada e episódio, não pelo visto por último', () => {
  const ultimo = maiorProgresso([
    { temporada: 2, episodio: 1, quando: 10 },
    { temporada: 1, episodio: 9, quando: 99 },
    { temporada: 2, episodio: 3, quando: 5 },
  ])
  assert.deepEqual([ultimo.temporada, ultimo.episodio], [2, 3])
  assert.equal(maiorProgresso([]), null)
})

test('próximo: o seguinte da temporada, depois o 1º da próxima; especiais ficam de fora', () => {
  const serie = { seasons: [
    { season_number: 0, episode_count: 3 },
    { season_number: 1, episode_count: 8 },
    { season_number: 2, episode_count: 10 },
  ] }
  assert.deepEqual(proximoCandidato(serie, { temporada: 1, episodio: 3 }), { temporada: 1, episodio: 4 })
  assert.deepEqual(proximoCandidato(serie, { temporada: 1, episodio: 8 }), { temporada: 2, episodio: 1 })
  assert.equal(proximoCandidato(serie, { temporada: 2, episodio: 10 }), null) // em dia com tudo
  assert.equal(proximoCandidato(serie, null), null)
})

test('já lançou: hoje e antes sim; amanhã e sem data, não', () => {
  const hoje = new Date(2026, 9, 12, 15)
  assert.equal(jaLancou('2026-10-12', hoje), true)
  assert.equal(jaLancou('2026-01-01', hoje), true)
  assert.equal(jaLancou('2026-10-13', hoje), false)
  assert.equal(jaLancou(null, hoje), false)
})
