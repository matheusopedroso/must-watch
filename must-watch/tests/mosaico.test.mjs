import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colunasDoMosaico } from '../src/utils/mosaico.js'

const POSTERES = Array.from({ length: 20 }, (_, i) => `/p${i}.jpg`)

test('colunasDoMosaico: 10 colunas alternando a direção, cada uma com o seu ritmo', () => {
  const colunas = colunasDoMosaico(POSTERES)
  assert.equal(colunas.length, 10)
  assert.deepEqual(colunas.map((c) => c.sobe), [true, false, true, false, true, false, true, false, true, false])
  assert.deepEqual(colunas.slice(0, 3).map((c) => c.duracao), [70, 85, 100])
  assert.ok(colunas.every((c) => c.posteres.length === 8))
})

test('colunasDoMosaico: vizinhas não repetem o pôster na mesma linha; sem pôster, sem colunas', () => {
  const colunas = colunasDoMosaico(POSTERES)
  for (let c = 1; c < colunas.length; c += 1) {
    colunas[c].posteres.forEach((p, i) => assert.notEqual(p, colunas[c - 1].posteres[i]))
  }
  assert.deepEqual(colunasDoMosaico([]), [])
  assert.deepEqual(colunasDoMosaico([null, '']), [])
  // poucos pôsteres: repete, mas preenche
  assert.deepEqual(colunasDoMosaico(['/a.jpg'], { colunas: 2, porColuna: 2 }).map((c) => c.posteres), [['/a.jpg', '/a.jpg'], ['/a.jpg', '/a.jpg']])
})
