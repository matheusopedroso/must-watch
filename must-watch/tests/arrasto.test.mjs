import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIMIAR_TROCA, alvoDoArrasto } from '../src/utils/arrasto.js'

test('puxão curto para a esquerda passa para o próximo', () => {
  assert.equal(alvoDoArrasto({ dx: -LIMIAR_TROCA, inicio: 2, perto: 2 }), 3)
})

test('puxão curto para a direita volta para o anterior', () => {
  assert.equal(alvoDoArrasto({ dx: LIMIAR_TROCA, inicio: 2, perto: 2 }), 1)
})

test('puxão longo vai para o slide mais perto do centro', () => {
  assert.equal(alvoDoArrasto({ dx: -900, inicio: 0, perto: 3 }), 3)
  assert.equal(alvoDoArrasto({ dx: 900, inicio: 4, perto: 1 }), 1)
})

test('abaixo do limiar, volta para onde estava', () => {
  assert.equal(alvoDoArrasto({ dx: -(LIMIAR_TROCA - 1), inicio: 2, perto: 3 }), 2)
  assert.equal(alvoDoArrasto({ dx: LIMIAR_TROCA - 1, inicio: 2, perto: 1 }), 2)
})
