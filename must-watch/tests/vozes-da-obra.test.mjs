/* "Dubladores desta obra": um cartão por pessoa (utils/vozesDaObra.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cartoesPorDublador, vozDe } from '@/utils/vozesDaObra'

const idDe = (d) => d.id || null
const victoria = { id: 'p1', nome: 'Victoria Dias' }
const pedro = { id: 'p2', nome: 'Pedro Augusto' }
const ana = { nome: 'Ana Sem Id' }

test('quem dubla dois personagens aparece uma vez só, com os dois', () => {
  const cartoes = cartoesPorDublador([
    { ator: { personagem: 'Xin Ran' }, dubladores: [victoria] },
    { ator: { personagem: 'Lei Zhen' }, dubladores: [pedro] },
    { ator: { personagem: '彭小苒' }, dubladores: [victoria] },
  ], idDe)
  assert.deepEqual(cartoes.map((c) => [c.id, c.personagens]), [['p1', ['Xin Ran', '彭小苒']], ['p2', ['Lei Zhen']]])
})

test('personagem com duas vozes: um cartão para cada pessoa; sem id, vale o nome', () => {
  const cartoes = cartoesPorDublador([{ ator: { nome: 'Ator', personagem: '' }, dubladores: [pedro, ana] }], idDe)
  assert.deepEqual(cartoes.map((c) => [c.id, c.personagens]), [['p2', ['Ator']], ['Ana Sem Id', ['Ator']]])
})

test('o texto da voz', () => {
  assert.equal(vozDe([]), '')
  assert.equal(vozDe(['A']), 'voz de A')
  assert.equal(vozDe(['A', 'B']), 'voz de A e B')
  assert.equal(vozDe(['A', 'B', 'C', 'D']), 'voz de A, B e mais 2')
})
