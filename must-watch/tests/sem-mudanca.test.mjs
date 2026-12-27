/*
 * A gravação que não muda nada (utils/semMudanca.js): o lote pula o dublador cujo índice já está igual
 * (27/12/2026: cada gravação em dubladores/ dispara o gatilho do espelho — Cloud Run e Pub/Sub).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mudaAlgo } from '@/utils/semMudanca'

const APAGAR = { apagar: true }
const ehApagar = (v) => v === APAGAR
const entrada = { chave: 'filme:9', titulo: 'T', ano: '2001', atorId: 1, personagem: 'X', estudio: 'Delart' }

test('mudaAlgo: o mesmo conteúdo com outra hora (atualizadoEm) não muda nada', () => {
  const atual = { nome: 'Mauro', obras: { 'filme:9|1': { ...entrada, atualizadoEm: 1 } } }
  assert.equal(mudaAlgo(atual, { obras: { 'filme:9|1': { ...entrada, atualizadoEm: 999 } } }, { ehApagar }), false)
})

test('mudaAlgo: campo diferente, campo novo ou documento novo mudam', () => {
  const atual = { obras: { 'filme:9|1': { ...entrada, atualizadoEm: 1 } } }
  assert.equal(mudaAlgo(atual, { obras: { 'filme:9|1': { ...entrada, estudio: 'Herbert Richers' } } }, { ehApagar }), true)
  assert.equal(mudaAlgo(atual, { obras: { 'filme:9|1': { ...entrada, anoDublagem: '2010' } } }, { ehApagar }), true)
  assert.equal(mudaAlgo(atual, { obras: { 'filme:8|2': entrada } }, { ehApagar }), true)
  assert.equal(mudaAlgo(null, { obras: { 'filme:9|1': entrada } }, { ehApagar }), true)
})

test('mudaAlgo: apagar o que não existe não muda; apagar o que existe muda', () => {
  const atual = { obras: { 'filme:9|1': { ...entrada, atualizadoEm: 1 } } }
  assert.equal(mudaAlgo(atual, { obras: { 'filme:9|1': { ...entrada, observacao: APAGAR, origem: APAGAR } } }, { ehApagar }), false)
  assert.equal(mudaAlgo(atual, { obras: { 'filme:9|1': { ...entrada, estudio: APAGAR } } }, { ehApagar }), true)
  assert.equal(mudaAlgo(atual, { obras: { 'filme:9|1': APAGAR } }, { ehApagar }), true)
  assert.equal(mudaAlgo(atual, { obras: { 'filme:7|1': APAGAR } }, { ehApagar }), false)
})

test('mudaAlgo: lista é trocada inteira (ordem conta); mapa é somado (o que não veio fica)', () => {
  const atual = { obras: { a: { lista: [1, 2], x: 1 } }, foto: '/f.jpg' }
  assert.equal(mudaAlgo(atual, { obras: { a: { lista: [1, 2] } } }, { ehApagar }), false)
  assert.equal(mudaAlgo(atual, { obras: { a: { lista: [2, 1] } } }, { ehApagar }), true)
  assert.equal(mudaAlgo(atual, { foto: '/f.jpg' }, { ehApagar }), false)
  assert.equal(mudaAlgo(atual, { foto: '/g.jpg' }, { ehApagar }), true)
})
