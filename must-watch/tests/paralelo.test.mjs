/* emParalelo: limite, ordem, erro por item e parar (utils/paralelo.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emParalelo } from '@/utils/paralelo'

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

test('respeita o limite e mantém a ordem', async () => {
  let ativos = 0
  let pico = 0
  const avancos = []
  const r = await emParalelo([30, 5, 20, 1, 10, 2], 2, async (ms, i) => {
    ativos++; pico = Math.max(pico, ativos)
    await esperar(ms)
    ativos--
    return i * 10
  }, { aoAvancar: (n) => avancos.push(n) })
  assert.deepEqual(r, [0, 10, 20, 30, 40, 50])
  assert.equal(pico, 2)
  assert.deepEqual(avancos, [1, 2, 3, 4, 5, 6])
})

test('erro num item vira undefined; lista vazia não trava', async () => {
  const r = await emParalelo([1, 2, 3], 3, async (n) => { if (n === 2) throw new Error('x'); return n })
  assert.deepEqual(r, [1, undefined, 3])
  assert.deepEqual(await emParalelo([], 4, async () => 1), [])
})

test('parar interrompe: os que faltam ficam undefined', async () => {
  let feitos = 0
  const r = await emParalelo([1, 2, 3, 4, 5], 1, async (n) => { feitos++; return n }, { parar: () => feitos >= 2 })
  assert.deepEqual(r, [1, 2, undefined, undefined, undefined])
})
