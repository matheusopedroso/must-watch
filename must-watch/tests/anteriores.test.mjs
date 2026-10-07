/* Marcar anteriores: o que oferecer ao marcar um episódio */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hojeIso, lancadosNaoVistos, planejarAnteriores, temporadasDe, textosAnteriores } from '@/utils/anteriores'

// vistos: { 'temporada-episodio': true }
const vistoEm = (lista) => {
  const s = new Set(lista)
  return (t, n) => s.has(`${t}-${n}`)
}
const temporadas = [{ numero: 1, episodios: 3 }, { numero: 2, episodios: 2 }, { numero: 3, episodios: 10 }]

test('temporadasDe: aceita detalhes normalizados ou o TMDB cru, sem especiais', () => {
  assert.deepEqual(temporadasDe({ temporadasDetalhes: [{ numero: 0, episodios: 5 }, { numero: 1, episodios: 8 }] }), [{ numero: 1, episodios: 8 }])
  assert.deepEqual(temporadasDe({ seasons: [{ season_number: 0, episode_count: 2 }, { season_number: 1, episode_count: 6 }] }), [{ numero: 1, episodios: 6 }])
  assert.deepEqual(temporadasDe(null), [])
})

test('marcou o 5 com nada visto: oferece 1 ao 4 e as temporadas anteriores', () => {
  const plano = planejarAnteriores({ temporada: 3, numero: 5, temporadas, visto: vistoEm([]) })
  assert.deepEqual(plano, { episodios: [1, 2, 3, 4], temporadas: [1, 2] })
})

test('só o que falta: episódios já vistos e temporadas completas ficam de fora', () => {
  const visto = vistoEm(['3-1', '3-3', '1-1', '1-2', '1-3']) // temporada 1 completa
  const plano = planejarAnteriores({ temporada: 3, numero: 4, temporadas, visto })
  assert.deepEqual(plano, { episodios: [2], temporadas: [2] })
})

test('primeiro episódio da primeira temporada: nada a oferecer', () => {
  const plano = planejarAnteriores({ temporada: 1, numero: 1, temporadas, visto: vistoEm([]) })
  assert.deepEqual(plano, { episodios: [], temporadas: [] })
  assert.equal(textosAnteriores({ numero: 1, ...plano }), null)
})

test('temporadas posteriores e sem episódios não entram', () => {
  const plano = planejarAnteriores({ temporada: 2, numero: 1, temporadas: [...temporadas, { numero: 0, episodios: 4 }, { numero: 1.5, episodios: 0 }], visto: vistoEm([]) })
  assert.deepEqual(plano.temporadas, [1])
})

test('textos: singular, plural e as duas coisas juntas', () => {
  assert.equal(textosAnteriores({ numero: 2, episodios: [1], temporadas: [] }).mensagem,
    'Você marcou o episódio 2. Marcar também o episódio 1 desta temporada como visto?')
  assert.equal(textosAnteriores({ numero: 5, episodios: [1, 2, 3, 4], temporadas: [] }).mensagem,
    'Você marcou o episódio 5. Marcar também os episódios 1 ao 4 desta temporada como vistos?')
  const ambos = textosAnteriores({ numero: 5, episodios: [1, 2, 3, 4], temporadas: [1, 2, 3] })
  assert.equal(ambos.titulo, 'Marcar o que vem antes também?')
  assert.equal(ambos.mensagem, 'Você marcou o episódio 5. Marcar também os episódios 1 ao 4 desta temporada e as temporadas 1, 2 e 3 como vistos?')
  assert.equal(textosAnteriores({ numero: 1, episodios: [], temporadas: [2] }).mensagem,
    'Você marcou o episódio 1. Marcar também a temporada 2 como vistos?')
})

test('lancadosNaoVistos: só episódios já lançados e ainda não vistos', () => {
  const episodios = [
    { numero: 1, data: '2026-09-01' },
    { numero: 2, data: '2026-10-07' }, // hoje: já lançou
    { numero: 3, data: '2026-10-08' }, // amanhã: fica de fora
    { numero: 4, data: null },         // sem data: entra
  ]
  assert.deepEqual(lancadosNaoVistos(episodios, (n) => n === 1, '2026-10-07'), [2, 4])
})

test('hojeIso: usa a data local (às 23h aqui ainda é hoje, mesmo já sendo amanhã em Londres)', () => {
  assert.equal(hojeIso(new Date(2026, 9, 7, 23, 30)), '2026-10-07')
  assert.equal(hojeIso(new Date(2026, 0, 5, 0, 1)), '2026-01-05')
})
