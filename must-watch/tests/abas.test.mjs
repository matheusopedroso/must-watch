import { test } from 'node:test'
import assert from 'node:assert/strict'
import { proximaAba } from '../src/utils/abas.js'

test('setas andam e dão a volta', () => {
  assert.equal(proximaAba('ArrowRight', 0, 3), 1)
  assert.equal(proximaAba('ArrowRight', 2, 3), 0, 'da última volta para a primeira')
  assert.equal(proximaAba('ArrowLeft', 0, 3), 2, 'da primeira volta para a última')
  assert.equal(proximaAba('ArrowLeft', 2, 3), 1)
})

test('Home e End vão para as pontas', () => {
  assert.equal(proximaAba('Home', 2, 5), 0)
  assert.equal(proximaAba('End', 0, 5), 4)
})

test('tecla que não é de navegação não mexe em nada', () => {
  for (const tecla of ['Enter', ' ', 'a', 'Tab', 'ArrowUp', 'ArrowDown', 'Escape']) {
    assert.equal(proximaAba(tecla, 1, 3), null, tecla)
  }
})

test('sem abas, nada acontece', () => {
  assert.equal(proximaAba('ArrowRight', 0, 0), null)
  assert.equal(proximaAba('Home', -1, 0), null)
})

test('índice fora da lista conta como a primeira (aba ativa que sumiu)', () => {
  assert.equal(proximaAba('ArrowRight', -1, 3), 1)
  assert.equal(proximaAba('ArrowRight', 9, 3), 1)
  assert.equal(proximaAba('ArrowLeft', -1, 3), 2)
})

test('uma aba só: a seta devolve ela mesma, sem sair da lista', () => {
  assert.equal(proximaAba('ArrowRight', 0, 1), 0)
  assert.equal(proximaAba('ArrowLeft', 0, 1), 0)
})
