/* Aba "Por dublador" do Elenco (utils/elencoPorDublador.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { elencoPorDublador, textoDosPersonagens } from '@/utils/elencoPorDublador'

const elenco = [
  { id: 1, nome: 'Masako Nozawa', personagem: 'Goku' },
  { id: 2, nome: 'Masako Nozawa', personagem: 'Gohan' },
  { id: 3, nome: 'Ryo Horikawa', personagem: 'Vegeta' },
  { id: 4, nome: 'Ator sem personagem', personagem: '' },
  { id: 1, nome: 'Masako Nozawa', personagem: 'Goku' }, // o mesmo ator nas duas listas
]
const dublagem = {
  1: [{ id: 100, nome: 'Wendel Bezerra', foto: '/w.jpg' }],
  2: [{ id: 100, nome: 'Wendel Bezerra' }],
  3: [{ local: 'mw-alfredo', nome: 'Alfredo Rollo' }],
  4: [{ id: 100, nome: 'Wendel Bezerra' }, { local: 'mw-alfredo', nome: 'Alfredo Rollo' }],
}

test('agrupa pela voz, de quem fez mais personagens para quem fez menos', () => {
  const grupos = elencoPorDublador(elenco, (a) => dublagem[a.id])
  assert.deepEqual(grupos.map((g) => [g.chave, g.dublador.nome, g.dublador.foto, g.personagens.length]), [
    ['t100', 'Wendel Bezerra', '/w.jpg', 3],
    ['lmw-alfredo', 'Alfredo Rollo', null, 2],
  ])
  assert.deepEqual(elencoPorDublador([], () => []), [])
})

test('a linha dos personagens', () => {
  const p = (personagem, ator = 'Ator') => ({ personagem, ator })
  assert.equal(textoDosPersonagens([p('Goku')]), 'Goku')
  assert.equal(textoDosPersonagens([p('Goku'), p('Gohan')]), 'Goku e Gohan')
  assert.equal(textoDosPersonagens([p('Goku'), p('Gohan'), p('')]), 'Goku, Gohan e Ator')
  assert.equal(textoDosPersonagens([p('A'), p('B'), p('C'), p('D')]), 'A, B e mais 2')
})

test('por dublador: na ordem do elenco (a aba Dubladores), quem dubla o protagonista vem primeiro', async () => {
  const { elencoPorDublador } = await import('@/utils/elencoPorDublador')
  const elenco = [{ id: 1, nome: 'Robert', personagem: 'Tony' }, { id: 2, nome: 'Chris', personagem: 'Steve' }, { id: 3, nome: 'Scarlett', personagem: 'Natasha' }]
  const vozes = { 1: [{ id: 10, nome: 'Marco Ribeiro' }], 2: [{ id: 20, nome: 'Duda Espinoza' }], 3: [{ id: 20, nome: 'Duda Espinoza' }] }
  assert.deepEqual(elencoPorDublador(elenco, (a) => vozes[a.id], { ordem: 'elenco' }).map((g) => g.dublador.nome), ['Marco Ribeiro', 'Duda Espinoza'])
  assert.deepEqual(elencoPorDublador(elenco, (a) => vozes[a.id]).map((g) => g.dublador.nome), ['Duda Espinoza', 'Marco Ribeiro'])
})
