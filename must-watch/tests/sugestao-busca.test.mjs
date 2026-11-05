import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarIndiceSugestoes, sugerirTitulos } from '../src/utils/sugestaoBusca.js'

// uma amostra da lista (scripts/titulosPopulares.mjs), na ordem de popularidade
const DOC = {
  versao: 1,
  titulos: [
    ['s', 1396, 'Breaking Bad'],
    ['f', 157336, 'Interestelar', 'Interstellar'],
    ['f', 238, 'O Poderoso Chefão', 'The Godfather'],
    ['f', 240, 'O Poderoso Chefão: Parte II', 'The Godfather Part II'],
    ['s', 66732, 'Stranger Things'],
    ['f', 559969, 'El Camino: A Breaking Bad Film'],
    ['f', 604, 'Matrix Reloaded', 'The Matrix Reloaded'],
    ['s', 1399, 'Game of Thrones'],
    ['f', 597, 'Titanic'],
  ],
}
const indice = criarIndiceSugestoes(DOC)
const nomes = (q) => sugerirTitulos(indice, q).map((s) => s.nome)

test('erro de digitação ou de fala: sugere o título parecido', () => {
  assert.equal(nomes('interestellar')[0], 'Interestelar')
  assert.equal(nomes('o poderozo chefao')[0], 'O Poderoso Chefão')
  assert.equal(nomes('brekin bad')[0], 'Breaking Bad') // antes do El Camino (palavras a mais)
  assert.equal(nomes('stranger tings')[0], 'Stranger Things')
  assert.equal(nomes('matrix reloded')[0], 'Matrix Reloaded')
  assert.equal(nomes('gamer of trones')[0], 'Game of Thrones')
  assert.equal(nomes('titanik')[0], 'Titanic')
})

test('sem sugestão: nada parecido, texto curto, ou o mesmo título', () => {
  assert.deepEqual(nomes('xyzqwe'), [])
  assert.deepEqual(nomes('ab'), [])
  assert.deepEqual(nomes('TITANIC'), []) // é o mesmo: não é "você quis dizer"
  assert.deepEqual(sugerirTitulos(null, 'titanic'), [])
  assert.deepEqual(sugerirTitulos(criarIndiceSugestoes({}), 'titanic'), [])
})

test('cada sugestão traz o tipo e o id do TMDB', () => {
  assert.deepEqual(sugerirTitulos(indice, 'interestellar')[0], { nome: 'Interestelar', tipo: 'filme', id: 157336 })
  assert.equal(sugerirTitulos(indice, 'brekin bad')[0].tipo, 'serie')
})
