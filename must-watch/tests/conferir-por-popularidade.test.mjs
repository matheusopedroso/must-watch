import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filaPorPopularidade, emLotes, comPosicao, TAMANHO_DO_LOTE } from '../src/utils/conferirPorPopularidade.js'

const ranking = new Map([['filme:603', 0], ['serie:1399', 1], ['filme:12', 2], ['filme:999', 3]])

test('a fila segue a popularidade e só leva as obras dubladas', () => {
  assert.deepEqual(filaPorPopularidade(ranking, new Set(['f12', 's1399', 'f777'])), ['serie:1399', 'filme:12'])
})

test('sem o índice das dubladas, a fila leva o ranking inteiro (a consulta filtra)', () => {
  assert.deepEqual(filaPorPopularidade(ranking, new Set()), ['filme:603', 'serie:1399', 'filme:12', 'filme:999'])
  assert.deepEqual(filaPorPopularidade(null, null), [])
})

test('lotes de 30, o limite do "in" do Firestore', () => {
  const lista = Array.from({ length: 65 }, (_, i) => `filme:${i}`)
  const lotes = emLotes(lista)
  assert.equal(TAMANHO_DO_LOTE, 30)
  assert.deepEqual(lotes.map((l) => l.length), [30, 30, 5])
  assert.deepEqual(emLotes([]), [])
})

test('os itens saem na ordem do ranking, com a posição a partir de 1', () => {
  const itens = [{ chave: 'filme:12' }, { chave: 'filme:555' }, { chave: 'filme:603' }]
  assert.deepEqual(comPosicao(itens, ranking).map((i) => [i.chave, i.posicao]), [['filme:603', 1], ['filme:12', 3], ['filme:555', null]])
})
