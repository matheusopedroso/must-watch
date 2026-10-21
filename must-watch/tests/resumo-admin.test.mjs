/* Saúde do beta (functions/resumoAdmin.js): ativos, uso por dia, novos, retenção e NPS */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { resumoDoBeta, nps } = require('../functions/resumoAdmin.js')
const { diaLocal } = require('../functions/testadores.js')

const DIA = 864e5
const agora = Date.UTC(2026, 9, 21, 15) // 21/10/2026, meio-dia em São Paulo
const diaHa = (n) => diaLocal(agora - n * DIA)

test('resumoDoBeta: ativos na semana e na anterior, novos, retenção e o gráfico de 14 dias', () => {
  const resgates = [
    { uid: 'a', em: agora - 20 * DIA }, // veterano, usou ontem
    { uid: 'b', em: agora - 10 * DIA }, // veterano, só usou há 9 dias
    { uid: 'c', em: agora - 2 * DIA }, // novo, usou hoje
    { uid: 'd', em: agora - 40 * DIA }, // antigo demais para a retenção, sumiu
  ]
  const usos = new Map([
    ['a', { dias: [diaHa(1), diaHa(8)] }],
    ['b', { dias: [diaHa(9)] }],
    ['c', { dias: [diaHa(0), diaHa(1)] }],
  ])
  const r = resumoDoBeta({ resgates, usos, notas: [10, 9, 7, 3], agora })
  assert.equal(r.testadores, 4)
  assert.deepEqual(r.ativos, { semana: 2, anterior: 2 })
  assert.deepEqual(r.novos, { semana: 1, anterior: 1 })
  assert.deepEqual(r.retencao, { pct: 50, base: 2 })
  assert.equal(r.porDia.length, 14)
  assert.deepEqual(r.porDia.at(-1), { dia: diaHa(0), pessoas: 1 })
  assert.equal(r.porDia.at(-2).pessoas, 2)
  assert.equal(r.mediaPorDia, 0.4) // 3 presenças em 7 dias
  assert.deepEqual(r.satisfacao, { nps: 25, respostas: 4 })
})

test('resumoDoBeta e nps: sem dados, sem quebrar', () => {
  const r = resumoDoBeta({ agora })
  assert.equal(r.testadores, 0)
  assert.equal(r.retencao, null)
  assert.deepEqual(r.satisfacao, { nps: null, respostas: 0 })
  assert.deepEqual(nps([NaN, 11, -1]), { nps: null, respostas: 0 })
})
