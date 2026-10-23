import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mapaDeNomes, destinoDaPessoa, nomeDaUrl } from '@/utils/destinoPessoa'

const lista = [
  { id: '123', nome: 'Marisa Leal', obras: 40 },
  { id: 'mw-marisa-leal', nome: 'Marisa leal', obras: 2 },
  { id: '9', nome: 'Wendel Bezerra', obras: 300 },
  { id: '10', nome: 'Homônimo', obras: 999 },
]

test('mapaDeNomes: nome igual sem acento fica com o de mais títulos e ignora desativado', () => {
  const mapa = mapaDeNomes(lista, (id) => id === '10')
  assert.equal(mapa.get('marisa leal').id, '123')
  assert.equal(mapa.has('homonimo'), false)
})

test('destinoDaPessoa: id vai direto, com o papel', () => {
  assert.deepEqual(destinoDaPessoa({ id: 55, nome: 'X', papel: 'diretor' }), { name: 'diretor', params: { id: '55' } })
})

test('destinoDaPessoa: nome achado na lista', () => {
  const mapa = mapaDeNomes(lista)
  assert.deepEqual(destinoDaPessoa({ nome: 'MARISA LEAL' }, mapa), { name: 'ator', params: { id: '123' } })
})

test('destinoDaPessoa: nome fora da lista vai para a página local com ?nome=', () => {
  assert.deepEqual(destinoDaPessoa({ nome: ' Paloma Nascimento ' }, new Map()), {
    name: 'ator', params: { id: 'mw-paloma-nascimento' }, query: { nome: 'Paloma Nascimento' },
  })
})

test('destinoDaPessoa: sem procurar, sem id e sem nome → null', () => {
  assert.equal(destinoDaPessoa({ nome: 'Fulano', procurar: false }), null)
  assert.equal(destinoDaPessoa({ nome: '  ' }, new Map()), null)
})

test('nomeDaUrl: só aceita o nome que dá o mesmo id', () => {
  assert.equal(nomeDaUrl('mw-paloma-nascimento', 'Paloma Nascimento'), 'Paloma Nascimento')
  assert.equal(nomeDaUrl('mw-paloma-nascimento', 'Outra Pessoa'), '')
  assert.equal(nomeDaUrl('mw-paloma-nascimento', undefined), '')
})
