import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registrarPendentes, sincronizarPendentes } from '@/services/pendentesSincronia'

test('pendentes: soma o que cada parte subiu; erro numa não para as outras', async () => {
  const chamadas = []
  registrarPendentes('a', async () => { chamadas.push('a'); return 3 })
  registrarPendentes('b', async () => { chamadas.push('b'); throw new Error('sem rede') })
  registrarPendentes('c', async () => { chamadas.push('c'); return 1 })
  registrarPendentes('a', async () => { chamadas.push('a2'); return 2 }) // registrar de novo troca
  assert.equal(await sincronizarPendentes(), 3)
  assert.deepEqual(chamadas, ['a2', 'b', 'c'])
})
