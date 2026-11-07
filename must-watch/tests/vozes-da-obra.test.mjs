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

test('quem faz a si mesmo (reality): "voz de" leva o nome da pessoa, não "Si mesmo"', () => {
  const grupos = [
    { ator: { nome: 'Rick Harrison', personagem: 'Si mesmo' }, dubladores: [{ nome: 'Guilherme Lopes' }] },
    { ator: { nome: 'Corey Harrison', personagem: 'Self' }, dubladores: [{ nome: 'Mauro Castro' }] },
  ]
  assert.deepEqual(cartoesPorDublador(grupos).map((c) => c.personagens), [['Rick Harrison'], ['Corey Harrison']])
})

test('a dica do cartão: os atores que a pessoa dubla, com o personagem', async () => {
  const { dicaDoCartao } = await import('@/utils/vozesDaObra')
  const [c] = cartoesPorDublador([
    { ator: { nome: 'Ian McShane', personagem: 'Shingo' }, dubladores: [victoria] },
    { ator: { nome: 'Outro', personagem: 'Lee' }, dubladores: [victoria] },
    { ator: { nome: 'Sem Papel', personagem: '' }, dubladores: [victoria] },
  ], idDe)
  assert.equal(dicaDoCartao(c), 'Com a voz de: Ian McShane (Shingo), Outro (Lee) e Sem Papel')
  assert.equal(dicaDoCartao({ atores: [{ nome: 'Ian McShane', personagem: 'Shingo' }] }), 'Com a voz de: Ian McShane (Shingo)')
  assert.equal(dicaDoCartao({ atores: [{ nome: 'Catherine O\'Hara', personagem: 'Sally (voz)' }] }), 'Com a voz de: Catherine O\'Hara (Sally)')
  assert.equal(dicaDoCartao({ atores: [] }), '')
})
