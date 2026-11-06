/* O nome brasileiro do personagem vai da obra para o índice do dublador (rotina: functions/personagensDublados.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { correcoesDePersonagens, comPersonagens } = require('../functions/personagensDublados.js')

const doc = (id, dados) => ({ id, data: () => dados })
const dubladores = [
  doc('99', { obras: { 'serie:60572|7': { chave: 'serie:60572', personagem: 'Satoshi (voice)' }, 'serie:60572|8': { chave: 'serie:60572', personagem: 'Jessie' } } }),
]
const dublagens = [
  doc('serie:60572', { chave: 'serie:60572', atores: {
    7: { lista: [{ id: 99, nome: 'Fábio Lucindo' }], personagem: 'Ash Ketchum' },
    8: { lista: [{ id: 99, nome: 'Fábio Lucindo' }], personagem: 'Jessie' }, // já igual
    9: { lista: [{ id: 99, nome: 'Fábio Lucindo' }] }, // sem nome brasileiro
    10: { lista: [{ id: 55, nome: 'Fora do índice' }], personagem: 'Brock' },
  } }),
]

test('só as entradas do índice com outro nome', () => {
  assert.deepEqual(correcoesDePersonagens(dubladores, dublagens), [{ dubladorId: '99', chaveIndice: 'serie:60572|7', personagem: 'Ash Ketchum' }])
})

test('a cópia para o resto da rotina já sai com o nome', () => {
  const docs = comPersonagens(dubladores, correcoesDePersonagens(dubladores, dublagens))
  assert.equal(docs[0].data().obras['serie:60572|7'].personagem, 'Ash Ketchum')
  assert.equal(docs[0].data().obras['serie:60572|7'].chave, 'serie:60572')
})
