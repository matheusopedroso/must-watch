import { test } from 'node:test'
import assert from 'node:assert/strict'
import { precisaCargaCompleta, semRemovidosLista, semRemovidosMapa, proximaMarca, comPendente, semPendente, CARGA_COMPLETA_A_CADA_MS } from '@/utils/sincronia'

const AGORA = 1_800_000_000_000

test('carga completa: 1ª vez, outra conta, vencida ou histórico apagado em outro lugar', () => {
  const estado = { uid: 'u1', marca: AGORA - 1000, completoEm: AGORA - 1000 }
  assert.equal(precisaCargaCompleta(null, 'u1', 0, AGORA), true)
  assert.equal(precisaCargaCompleta({ ...estado, marca: 0 }, 'u1', 0, AGORA), true)
  assert.equal(precisaCargaCompleta(estado, 'u2', 0, AGORA), true)
  assert.equal(precisaCargaCompleta({ ...estado, completoEm: AGORA - CARGA_COMPLETA_A_CADA_MS - 1 }, 'u1', 0, AGORA), true)
  assert.equal(precisaCargaCompleta(estado, 'u1', AGORA - 500, AGORA), true)
  assert.equal(precisaCargaCompleta(estado, 'u1', AGORA - 5000, AGORA), false)
})

test('lápides tiram do aparelho, menos o que está pendente de subir', () => {
  const itens = [{ chave: 'a' }, { chave: 'b' }, { chave: 'c' }]
  assert.deepEqual(semRemovidosLista(itens, ['a', 'b'], ['b']).map((i) => i.chave), ['b', 'c'])
  assert.deepEqual(semRemovidosMapa({ x: 1, y: 2 }, ['x', 'z'], []), { y: 2 })
  assert.equal(semRemovidosLista(itens, []), itens)
})

test('próxima marca: maior hora vista; sem nenhuma, o relógio menos 10 min', () => {
  assert.equal(proximaMarca(100, 200, AGORA), 200)
  assert.equal(proximaMarca(300, 0, AGORA), 300)
  assert.equal(proximaMarca(0, 0, AGORA), AGORA - 600_000)
})

test('pendentes sem repetição', () => {
  assert.deepEqual(comPendente(comPendente([], 'a'), 'a'), ['a'])
  assert.deepEqual(semPendente(['a', 'b'], 'a'), ['b'])
})
