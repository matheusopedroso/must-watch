import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIMITE_SORTEIOS, diaLocal, usadosHoje, restantesHoje, registrarSorteio } from '@/utils/limiteSorteio'

const HOJE = new Date(2026, 9, 8, 13, 0).getTime()
const AMANHA = new Date(2026, 9, 9, 0, 1).getTime()

test('conta os sorteios do dia e para no limite', () => {
  let estado = null
  assert.equal(restantesHoje(estado, HOJE), LIMITE_SORTEIOS)
  for (let i = 0; i < LIMITE_SORTEIOS; i++) estado = registrarSorteio(estado, HOJE)
  assert.deepEqual(estado, { dia: diaLocal(HOJE), usados: LIMITE_SORTEIOS })
  assert.equal(restantesHoje(estado, HOJE), 0)
  assert.equal(restantesHoje(registrarSorteio(estado, HOJE), HOJE), 0) // nunca negativo
})

test('vira o dia: zera; estado quebrado conta como zero', () => {
  const estado = { dia: diaLocal(HOJE), usados: 5 }
  assert.equal(usadosHoje(estado, AMANHA), 0)
  assert.deepEqual(registrarSorteio(estado, AMANHA), { dia: diaLocal(AMANHA), usados: 1 })
  assert.equal(usadosHoje({ dia: diaLocal(HOJE), usados: 'x' }, HOJE), 0)
  assert.equal(usadosHoje('lixo', HOJE), 0)
})
