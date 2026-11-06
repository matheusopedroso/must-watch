import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAIXAS, SEM_NOTA, idDoDocumento, mesmasFaixas, montarFaixas, mover, origemDoParam, paraGravar, paramDaOrigem, totalRankeado } from '@/utils/tierList'

const itens = ['filme:1', 'filme:2', 'filme:3', 'filme:4'].map((chave, i) => ({ chave, titulo: `T${i + 1}` }))
const chaves = (lista) => lista.map((m) => m.chave)

test('origem: da rota e para a rota; inválida vira null', () => {
  assert.deepEqual(origemDoParam('franquia-1241'), { tipo: 'franquia', id: 1241 })
  assert.deepEqual(origemDoParam('colecao-terror-anos-80'), { tipo: 'colecao', id: 'terror-anos-80' })
  assert.equal(origemDoParam('franquia-abc'), null)
  assert.equal(origemDoParam('lista-1'), null)
  assert.equal(origemDoParam(''), null)
  assert.equal(paramDaOrigem({ tipo: 'franquia', id: '10' }), 'franquia-10')
  assert.equal(idDoDocumento('u1', { tipo: 'colecao', id: 'harry-potter' }), 'u1_colecao-harry-potter')
  assert.equal(idDoDocumento('', { tipo: 'franquia', id: 1 }), '')
})

test('montarFaixas: a ordem salva; o resto (e o que é novo) em Sem nota; chave que saiu some', () => {
  const f = montarFaixas(itens, { S: ['filme:3'], A: ['filme:9', 'filme:1'], B: ['filme:3'] })
  assert.deepEqual(chaves(f.S), ['filme:3'])
  assert.deepEqual(chaves(f.A), ['filme:1'])
  assert.deepEqual(chaves(f.B), [], 'uma chave vale uma vez só')
  assert.deepEqual(chaves(f[SEM_NOTA]), ['filme:2', 'filme:4'])
  assert.equal(totalRankeado(f), 2)
})

test('paraGravar: só as chaves das cinco faixas; mesmasFaixas compara', () => {
  const f = montarFaixas(itens, { S: ['filme:2'] })
  const g = paraGravar(f)
  assert.deepEqual(Object.keys(g), FAIXAS)
  assert.deepEqual(g.S, ['filme:2'])
  assert.equal(mesmasFaixas(g, paraGravar(montarFaixas(itens, g))), true)
  assert.equal(mesmasFaixas(g, { ...g, A: ['filme:1'] }), false)
})

test('mover: para outra faixa, no fim ou na posição; faixa inválida não muda nada', () => {
  let f = montarFaixas(itens, { S: ['filme:1', 'filme:2'] })
  f = mover(f, 'filme:3', 'S', 1)
  assert.deepEqual(chaves(f.S), ['filme:1', 'filme:3', 'filme:2'])
  f = mover(f, 'filme:1', SEM_NOTA)
  assert.deepEqual(chaves(f[SEM_NOTA]), ['filme:4', 'filme:1'])
  assert.equal(mover(f, 'filme:2', 'Z'), f)
  assert.equal(mover(f, 'filme:99', 'A'), f)
})
