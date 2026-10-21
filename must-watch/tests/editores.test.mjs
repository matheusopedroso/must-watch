import { test } from 'node:test'
import assert from 'node:assert/strict'
import { descricaoDoPedido, entradasDoPedido, entradasParaDesfazer, mudancasDaEdicao, resumoDaEdicao } from '../src/utils/editores.js'

const EDICAO = {
  chave: 'filme:603',
  atores: { 6384: { id: 6384, nome: 'Keanu Reeves', personagem: 'Neo' }, 530: { id: 530, nome: 'Carrie-Anne Moss', personagem: null } },
  antes: { atores: { 6384: [{ nome: 'Marcio Seixas' }], 530: [] }, ficha: { versoes: [{}] } },
  depois: { atores: { 6384: [{ nome: 'Garcia Júnior' }], 530: [{ nome: 'Mabel Cezar' }] }, ficha: { versoes: [{}, {}] } },
}

test('mudancasDaEdicao: antes → depois de cada ator e da ficha', () => {
  const { atores, ficha } = mudancasDaEdicao(EDICAO)
  const neo = atores.find((a) => a.id === '6384')
  assert.equal(neo.antes, 'Marcio Seixas')
  assert.equal(neo.depois, 'Garcia Júnior')
  assert.equal(neo.personagem, 'Neo')
  assert.equal(atores.find((a) => a.id === '530').novo, true)
  assert.deepEqual(ficha, { antes: 1, depois: 2 })
  assert.equal(resumoDaEdicao(EDICAO), '2 vozes · ficha')
  assert.equal(resumoDaEdicao({}), 'sem mudança')
})

test('entradasParaDesfazer: volta à lista de antes (vazia tira o ator)', () => {
  const e = entradasParaDesfazer(EDICAO)
  assert.deepEqual(e.find((x) => x.ator.id === 6384).lista, [{ nome: 'Marcio Seixas' }])
  assert.deepEqual(e.find((x) => x.ator.id === 530).lista, [])
  assert.equal(e.find((x) => x.ator.id === 6384).ator.nome, 'Keanu Reeves')
})

test('descricaoDoPedido e entradasDoPedido', () => {
  const pedido = {
    tipo: 'atores',
    itens: [
      { ator: { id: 1, nome: 'Ator A', personagem: 'X' }, antes: [{ nome: 'Fulano' }, { nome: 'Ciclano' }], depois: [{ nome: 'Fulano' }] },
      { ator: { id: 2, nome: 'Ator B' }, antes: [{ nome: 'Beltrano' }], depois: [] },
    ],
  }
  assert.deepEqual(descricaoDoPedido(pedido), ['Ator A (X): tirar Ciclano · fica Fulano', 'Ator B: tirar Beltrano'])
  assert.deepEqual(entradasDoPedido(pedido).map((e) => [e.ator.id, e.lista.length]), [[1, 1], [2, 0]])
  assert.deepEqual(descricaoDoPedido({ tipo: 'obra' }), ['Apagar toda a dublagem da obra'])
  assert.deepEqual(descricaoDoPedido({ tipo: 'ficha', antes: { versoes: [{}, {}] }, depois: { versoes: [{}] } }), ['Ficha da dublagem: 2 → 1 versão'])
})

test('pedidoDesatualizado: a obra mudou depois do pedido', async () => {
  const { pedidoDesatualizado } = await import('../src/utils/editores.js')
  const p = { tipo: 'atores', itens: [{ ator: { id: 1 }, antes: [{ nome: 'A' }], depois: [] }] }
  assert.equal(pedidoDesatualizado(p, { atores: { 1: [{ nome: 'A' }] } }), false)
  assert.equal(pedidoDesatualizado(p, { atores: { 1: [{ nome: 'A' }, { nome: 'B' }] } }), true)
  assert.equal(pedidoDesatualizado({ tipo: 'ficha', antes: { versoes: [{}] } }, { ficha: [{}, {}] }), true)
  assert.equal(pedidoDesatualizado({ tipo: 'obra' }, {}), false)
})
