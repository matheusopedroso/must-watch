import { test } from 'node:test'
import assert from 'node:assert/strict'
import { barrasDoGrafico, diaCurto, textoNps, variacao } from '../src/utils/saudeBeta.js'

test('variacao e textoNps', () => {
  assert.deepEqual(variacao(12, 9), { texto: '+3 que a semana anterior', tom: 'sobe' })
  assert.deepEqual(variacao(5, 8), { texto: '−3 que a semana anterior', tom: 'desce' })
  assert.equal(variacao(4, 4).tom, 'igual')
  assert.equal(textoNps(40), '+40')
  assert.equal(textoNps(-10), '−10')
  assert.equal(textoNps(0), '0')
  assert.equal(textoNps(null), '–')
})

test('barrasDoGrafico e diaCurto', () => {
  const barras = barrasDoGrafico([{ dia: '2026-10-20', pessoas: 0 }, { dia: '2026-10-21', pessoas: 8 }, { dia: '2026-10-22', pessoas: 4 }])
  assert.deepEqual(barras.map((b) => b.altura), [4, 100, 50])
  assert.deepEqual(barrasDoGrafico([]), [])
  assert.equal(diaCurto('2026-10-21'), '21/10')
  assert.equal(diaCurto('x'), '')
})
