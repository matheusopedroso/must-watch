/* Escolher personagens de uma voz pela obra (utils/escolhaPersonagens.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { personagensVisiveis, totalDaBusca } from '@/utils/escolhaPersonagens'

const lista = [
  { chave: 'a', titulo: 'Série Nova', personagem: 'Fulano' },
  { chave: 'b', titulo: 'Outra Série', personagem: 'Beltrano' },
  { chave: 'c', titulo: 'Filme Recente', personagem: 'Ciclano' },
  { chave: 'd', titulo: 'One Piece', personagem: 'Zoro' },
  { chave: 'e', titulo: 'Bob Esponja', personagem: 'Lula Molusco' },
]

test('sem busca: os escolhidos na frente e os primeiros da lista até o máximo', () => {
  assert.deepEqual(personagensVisiveis(lista, { max: 3 }).map((o) => o.chave), ['a', 'b', 'c'])
  assert.deepEqual(personagensVisiveis(lista, { escolhidos: ['e'], max: 3 }).map((o) => o.chave), ['e', 'a', 'b'])
})

test('busca pela obra ou pelo personagem, sem acento; os escolhidos continuam à vista', () => {
  assert.deepEqual(personagensVisiveis(lista, { busca: 'one piece' }).map((o) => o.chave), ['d'])
  assert.deepEqual(personagensVisiveis(lista, { busca: 'LULA' }).map((o) => o.chave), ['e'])
  assert.deepEqual(personagensVisiveis(lista, { busca: 'serie', escolhidos: ['d'] }).map((o) => o.chave), ['d', 'a', 'b'])
  assert.equal(totalDaBusca(lista, 'série'), 2)
  assert.equal(totalDaBusca(lista, ''), 5)
  // id próprio (o cartão usa "chave|personagem")
  assert.deepEqual(personagensVisiveis(lista, { escolhidos: ['c|Ciclano'], idDe: (o) => `${o.chave}|${o.personagem}`, max: 2 }).map((o) => o.chave), ['c', 'a'])
})
