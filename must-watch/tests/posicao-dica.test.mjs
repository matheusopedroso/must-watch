import { test } from 'node:test'
import assert from 'node:assert/strict'
import { posicaoDaDica } from '../src/utils/posicaoDica.js'

const tela = { width: 1000, height: 800 }
const dica = { width: 120, height: 30 }

test('em cima e centralizada quando cabe', () => {
  const p = posicaoDaDica({ left: 400, top: 300, width: 100, height: 40 }, dica, tela)
  assert.deepEqual(p, { x: 390, y: 262, lado: 'cima', seta: 60 })
})

test('sem espaço em cima, vai para baixo', () => {
  const p = posicaoDaDica({ left: 400, top: 10, width: 100, height: 40 }, dica, tela)
  assert.equal(p.lado, 'baixo')
  assert.equal(p.y, 58)
})

test('nunca sai da tela pelos lados, e a seta continua apontando para o elemento', () => {
  const esquerda = posicaoDaDica({ left: 0, top: 300, width: 20, height: 20 }, dica, tela)
  assert.equal(esquerda.x, 8)
  assert.equal(esquerda.seta, 12, 'a seta não sai da dica')
  const direita = posicaoDaDica({ left: 980, top: 300, width: 20, height: 20 }, dica, tela)
  assert.equal(direita.x, 1000 - 120 - 8)
  assert.equal(direita.seta, 120 - 12, 'perto da borda, a seta para na ponta da dica')
})
