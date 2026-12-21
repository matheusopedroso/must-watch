import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumoDaConferencia, SETE_DIAS } from '../src/utils/progressoConferencia.js'

test('revisadas = conferidas + cadastradas à mão; a porcentagem arredonda para baixo', () => {
  const r = resumoDaConferencia({ total: 13419, automaticas: 12000, conferidas: 900, semana: 40 })
  assert.deepEqual(r, { total: 13419, automaticas: 12000, conferidas: 900, aMao: 519, revisadas: 1419, porcentagem: 10, semana: 40 })
})

test('índice atrasado (total menor que as contagens) não dá número negativo', () => {
  const r = resumoDaConferencia({ total: 100, automaticas: 90, conferidas: 20, semana: 50 })
  assert.equal(r.total, 110); assert.equal(r.aMao, 0); assert.equal(r.semana, 20); assert.equal(r.porcentagem, 18)
})

test('base vazia', () => {
  assert.equal(resumoDaConferencia().porcentagem, 0)
  assert.equal(SETE_DIAS, 604800000)
})
