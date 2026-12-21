import { test } from 'node:test'
import assert from 'node:assert/strict'
import { candidatosSemObras, motivoParaFicar, GRUPOS_SEM_OBRAS } from '../src/utils/limparSemObras.js'
import { apareceNaLista, FILTROS_ADMIN } from '../src/utils/dubladores.js'

test('candidatos: quem o índice da Busca diz ter 0 títulos, por nome', () => {
  const itens = [{ id: '1', nome: 'Zé', obras: 0 }, { id: '2', nome: 'Ana', obras: 3 }, { id: 'mw-b', nome: 'Bia', obras: 0 }]
  assert.deepEqual(candidatosSemObras(itens).map((d) => d.id), ['mw-b', '1'])
})

test('fica quem tem obras de verdade, vozes adicionais ou crédito de direção/tradução; o resto pode sair', () => {
  assert.equal(motivoParaFicar({ obras: [{ chave: 'filme:1' }], vozesAdicionais: [], creditos: null }), 'obras')
  assert.equal(motivoParaFicar({ obras: [], vozesAdicionais: [{ chave: 'filme:2' }], creditos: null }), 'vozes')
  assert.equal(motivoParaFicar({ obras: [], vozesAdicionais: [], creditos: { direcao: [{}], traducao: [] } }), 'creditos')
  assert.equal(motivoParaFicar({ obras: [], vozesAdicionais: [], creditos: { direcao: [], traducao: [{}] } }), 'creditos')
  assert.equal(motivoParaFicar({ obras: [], vozesAdicionais: [], creditos: { direcao: [], traducao: [] } }), null)
  assert.equal(motivoParaFicar({}), null)
})

test('a leitura que falhou nunca vira "pode apagar"', () => {
  assert.equal(motivoParaFicar({ erro: 'sem rede' }), 'erro')
})

test('grupos na ordem: pode apagar primeiro', () => {
  assert.deepEqual(GRUPOS_SEM_OBRAS, ['apagar', 'obras', 'vozes', 'creditos', 'erro'])
})

test('filtro de admin "Sem obras"', () => {
  assert.ok(FILTROS_ADMIN.some((f) => f.id === 'semObras'))
  const base = { ehAdmin: true, filtro: 'semObras', desativado: false, semTmdb: false }
  assert.equal(apareceNaLista({ ...base, semObras: true }), true)
  assert.equal(apareceNaLista({ ...base, semObras: false }), false)
})
