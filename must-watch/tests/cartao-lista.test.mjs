import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dadosDaLista, destaqueDaLista, posteresDaLista, temCartaoLista } from '@/utils/cartaoLista'

const itens = [
  { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'A', poster: '/a.jpg', fundo: '/fa.jpg' },
  { chave: 'serie:2', tipo: 'serie', id: 2, titulo: 'B', poster: '/b.jpg' },
  { chave: 'filme:3', tipo: 'filme', id: 3, titulo: 'C', poster: null },
  { chave: 'filme:4', tipo: 'filme', id: 4, titulo: 'D', poster: '/d.jpg', fundo: '/fd.jpg' },
]

test('cartão da lista: nome, linha com os tipos, cena da capa e pôsteres com a capa primeiro', () => {
  const d = dadosDaLista({ nome: ' Favoritos ', itens, capaChave: 'filme:4', jaVi: (c) => c === 'filme:1', perfil: { nome: 'Ana', sobrenome: 'Lima' }, cor: '#fff' })
  assert.equal(d.sobre, 'MINHA LISTA')
  assert.equal(d.nome, 'Favoritos')
  assert.equal(d.linha, '4 títulos · 3 filmes · 1 série')
  assert.equal(d.cena, '/fd.jpg')
  assert.deepEqual(d.posteres.map((p) => p.poster), ['/d.jpg', '/a.jpg', '/b.jpg'])
  assert.deepEqual(d.progresso, { vistos: 1, total: 4, pct: 25, texto: 'Já vi 1 de 4' })
  assert.equal(d.pessoa, 'Ana Lima')
  assert.ok(temCartaoLista(d))
})

test('cartão da lista: banner vence a capa; de outra pessoa, "LISTA DE"; numerada com #', () => {
  const numerada = itens.map((i, n) => ({ ...i, posicao: 4 - n }))
  const d = dadosDaLista({ nome: 'Top', itens: numerada, banner: '/banner.jpg', dono: { nome: 'Bruno Souza' }, ehDono: false })
  assert.equal(d.sobre, 'LISTA DE BRUNO')
  assert.equal(d.cena, '/banner.jpg')
  // na ordem da lista (#1 primeiro), sem o que não tem pôster
  assert.deepEqual(d.posteres, [{ poster: '/d.jpg', posicao: 1 }, { poster: '/b.jpg', posicao: 3 }, { poster: '/a.jpg', posicao: 4 }])
  assert.equal(d.progresso, null)
  assert.equal(dadosDaLista({ nome: 'Top', itens: numerada }).sobre, 'MINHA LISTA NUMERADA')
})

test('cartão da lista: sem título ou sem nome não há cartão; todos vistos', () => {
  assert.equal(dadosDaLista({ nome: 'X', itens: [] }), null)
  assert.equal(dadosDaLista({ nome: '', itens }), null)
  assert.equal(dadosDaLista({ nome: 'X', itens, jaVi: () => true }).progresso.texto, 'Já vi todos')
  assert.equal(destaqueDaLista(itens, null).chave, 'filme:1')
  assert.deepEqual(posteresDaLista(itens, { max: 2 }).map((p) => p.poster), ['/a.jpg', '/b.jpg'])
})
