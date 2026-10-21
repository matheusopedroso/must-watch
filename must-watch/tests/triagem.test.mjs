import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acaoDaTecla, alvosDaAcao, proximoIndice } from '../src/utils/triagem.js'

test('acaoDaTecla: J/K/setas, X, A, R e Esc; nada digitando ou com Ctrl', () => {
  assert.equal(acaoDaTecla({ key: 'j' }), 'descer')
  assert.equal(acaoDaTecla({ key: 'ArrowUp' }), 'subir')
  assert.equal(acaoDaTecla({ key: 'X' }), 'marcar')
  assert.equal(acaoDaTecla({ key: 'a' }), 'a')
  assert.equal(acaoDaTecla({ key: 'r' }), 'r')
  assert.equal(acaoDaTecla({ key: 'Escape' }), 'limpar')
  assert.equal(acaoDaTecla({ key: 'q' }), null)
  assert.equal(acaoDaTecla({ key: 'a', ctrlKey: true }), null)
  assert.equal(acaoDaTecla({ key: 'a', target: { tagName: 'INPUT' } }), null)
  assert.equal(acaoDaTecla({ key: 'a', target: { tagName: 'DIV', isContentEditable: true } }), null)
})

test('proximoIndice: começa no primeiro (ou no último subindo) e não passa das pontas', () => {
  assert.equal(proximoIndice(-1, 5, 1), 0)
  assert.equal(proximoIndice(-1, 5, -1), 4)
  assert.equal(proximoIndice(4, 5, 1), 4)
  assert.equal(proximoIndice(0, 5, -1), 0)
  assert.equal(proximoIndice(2, 5, 1), 3)
  assert.equal(proximoIndice(2, 0, 1), -1)
})

test('alvosDaAcao: os marcados, ou o do foco', () => {
  const itens = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(alvosDaAcao(itens, new Set(['c', 'a']), 1).map((i) => i.id), ['a', 'c'])
  assert.deepEqual(alvosDaAcao(itens, new Set(), 1).map((i) => i.id), ['b'])
  assert.deepEqual(alvosDaAcao(itens, new Set(), -1), [])
})
