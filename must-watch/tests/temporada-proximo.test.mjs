/* Temporada: "Ir para o próximo" que a pessoa ainda não viu */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { proximoNaoVisto } from '@/utils/temporadas'

const eps = [1, 2, 3, 4, 5].map((numero) => ({ numero, data: `2026-10-0${numero}` }))
const vistos = (...n) => (x) => n.includes(x)

test('o primeiro já exibido e não visto, só depois de começar a temporada', () => {
  assert.equal(proximoNaoVisto(eps, vistos(1, 2), '2026-10-19'), 3)
  assert.equal(proximoNaoVisto(eps, vistos(1, 3), '2026-10-19'), 2)          // pulou o 2
  assert.equal(proximoNaoVisto(eps, vistos(), '2026-10-19'), null)           // não começou: o 1º já está no topo
  assert.equal(proximoNaoVisto(eps, vistos(1, 2, 3, 4, 5), '2026-10-19'), null) // em dia
  assert.equal(proximoNaoVisto(eps, vistos(1, 2, 3), '2026-10-03'), null)    // o 4 ainda não saiu
  assert.equal(proximoNaoVisto([{ numero: 1, data: null }, { numero: 2, data: null }], vistos(1), '2026-10-19'), 2)
})
