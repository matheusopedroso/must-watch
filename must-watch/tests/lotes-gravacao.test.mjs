import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_BYTES, planoDeLotes, tamanhoAproximado } from '../src/utils/lotesGravacao.js'

test('lotes: param por número de operações e por tamanho, mantendo a ordem', () => {
  const itens = Array.from({ length: 900 }, (_, i) => ({ i, tamanho: 100 }))
  assert.deepEqual(planoDeLotes(itens).map((l) => l.length), [400, 400, 100])
  // 40 índices de dublador de ~500 KB (o caso do "juntar estúdios"): nunca passa de 8 MB por pedido
  const grandes = Array.from({ length: 40 }, (_, i) => ({ i, tamanho: 500 * 1024 }))
  const lotes = planoDeLotes(grandes)
  assert.ok(lotes.every((l) => l.reduce((n, x) => n + x.tamanho, 0) <= MAX_BYTES))
  assert.deepEqual(lotes.flat().map((x) => x.i), grandes.map((x) => x.i))
  // um item sozinho maior que o limite vai num lote só dele
  assert.deepEqual(planoDeLotes([{ tamanho: 10 }, { tamanho: MAX_BYTES + 1 }, { tamanho: 10 }]).map((l) => l.length), [1, 1, 1])
  assert.deepEqual(planoDeLotes([]), [])
})

test('tamanho aproximado: o JSON em bytes (acento conta 2)', () => {
  assert.equal(tamanhoAproximado({ a: 'é' }), '{"a":"é"}'.length + 1)
  assert.equal(tamanhoAproximado(undefined), 4)
})
