import { test } from 'node:test'
import assert from 'node:assert/strict'
import { episodiosNoAr, progressoSerie } from '@/utils/progressoSerie'

const resumo = {
  seasons: [{ season_number: 0, episode_count: 5 }, { season_number: 1, episode_count: 8 }, { season_number: 2, episode_count: 10 }],
  ultimoEpisodio: { temporada: 2, episodio: 4 }, // a 2ª temporada está no ar: só 4 dos 10 saíram
}

test('episódios no ar: até o último exibido, sem especiais', () => {
  assert.equal(episodiosNoAr(resumo), 12)
  assert.equal(episodiosNoAr({ ...resumo, ultimoEpisodio: null }), 18)
  assert.equal(episodiosNoAr({ seasons: [] }), 0)
  assert.equal(episodiosNoAr(null), 0)
})

test('progresso: fração limitada a 1; sem dados, null', () => {
  assert.deepEqual(progressoSerie(resumo, 3), { vistos: 3, total: 12, fracao: 0.25 })
  assert.equal(progressoSerie(resumo, 20).fracao, 1) // marcou especiais ou episódio a mais
  assert.equal(progressoSerie({ seasons: [] }, 3), null)
})
