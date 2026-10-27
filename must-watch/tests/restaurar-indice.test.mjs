/* Restaurar o índice dos dubladores a partir das obras (functions/restaurarIndice.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { agruparPorDublador } = require('../functions/restaurarIndice.js')
const { encontrarOrfaos } = require('../functions/indices.js')
const { prepararReparo } = require('../functions/repararIndice.js')

const doc = (id, dados) => ({ id, data: () => dados })

test('o índice zerado volta inteiro a partir das obras, sem mexer no que ele tem hoje', async () => {
  // o Mauro Ramos depois do `obras: {}`: só a obra de hoje (Trato Feito)
  const dubladores = [doc('1996790', { nome: 'Mauro Ramos', obras: { 'serie:21755|4064267': { chave: 'serie:21755', atorId: 4064267, titulo: 'Trato Feito' } } })]
  const obras = [
    doc('filme:1248832', { chave: 'filme:1248832', atores: { 1230: { lista: [{ id: 1996790, nome: 'Mauro Ramos', estudio: 'Delart' }] } } }),
    doc('filme:920', { chave: 'filme:920', atores: { 1230: { lista: [{ id: 1996790, nome: 'Mauro Ramos' }, { local: 'mw-x', nome: 'X' }] } } }),
    doc('serie:21755', { chave: 'serie:21755', atores: { 4064267: { lista: [{ id: 1996790, nome: 'Mauro Ramos' }] } } }),
  ]
  const atores = {
    1230: { nome: 'John Goodman', obras: {
      'filme:1248832': { chave: 'filme:1248832', tipo: 'filme', id: 1248832, titulo: 'Digger', ano: '2025', personagem: 'President Compson' },
      'filme:920': { chave: 'filme:920', tipo: 'filme', id: 920, titulo: 'Carros', ano: '2006' },
    } },
  }
  const db = { getAll: async (...refs) => refs.map((r) => ({ id: r.id, exists: Boolean(atores[r.id]), data: () => atores[r.id] })), collection: () => ({ doc: (id) => ({ id }) }) }
  const { ausentes } = encontrarOrfaos(dubladores, obras)
  const reparo = await prepararReparo(db, dubladores, { revisar: [], ausentes })
  const porDublador = agruparPorDublador(reparo.prontas)
  assert.deepEqual(Object.keys(porDublador), ['1996790', 'mw-x'])
  assert.deepEqual(Object.keys(porDublador['1996790'].obras).sort(), ['filme:1248832|1230', 'filme:920|1230'], 'o Trato Feito de hoje não é regravado')
  const digger = porDublador['1996790'].obras['filme:1248832|1230']
  assert.equal(digger.titulo, 'Digger')
  assert.equal(digger.personagem, 'President Compson')
  assert.equal(digger.estudio, 'Delart')
  assert.equal(reparo.apagadas, 0, 'nada é apagado')
})
