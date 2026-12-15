// A aba Elenco em cards (utils/elencoDoCarrossel.js): os 20 do carrossel e o rótulo das vozes do card
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { elencoDoCarrossel, rotuloDasVozes } from '@/utils/elencoDoCarrossel'

test('os 20 do carrossel: principais, depois os demais com voz, sem repetir', () => {
  const p = (id) => ({ id, nome: `A${id}` })
  const principais = Array.from({ length: 15 }, (_, i) => p(i + 1))
  const secundarios = [p(3), p(100), p(101), p(102), p(103), p(104), p(105), p(106)]
  const comVoz = new Set([100, 102, 103, 104, 105, 106, 3])
  const r = elencoDoCarrossel(principais, secundarios, (x) => comVoz.has(x.id))
  assert.equal(r.length, 20)
  assert.deepEqual(r.slice(15).map((x) => x.id), [100, 102, 103, 104, 105]) // 101 sem voz fica fora; 3 não repete
  assert.deepEqual(elencoDoCarrossel([p(1)], [], () => false).map((x) => x.id), [1])
  assert.deepEqual(elencoDoCarrossel([], [], () => true), [])
})

test('o rótulo das vozes do card', () => {
  assert.equal(rotuloDasVozes([]), '')
  assert.equal(rotuloDasVozes([{ nome: 'Wendel Bezerra' }]), 'Voz: Wendel Bezerra')
  assert.equal(rotuloDasVozes([{ nome: 'A' }, { nome: 'B' }]), '2 vozes')
})
