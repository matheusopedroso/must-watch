/* Restaurar o índice dos dubladores a partir das obras (functions/restaurarIndice.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { agruparPorDublador, entradasSemFoto, gravacoesDeFotos } = require('../functions/restaurarIndice.js')
const { encontrarOrfaos } = require('../functions/indices.js')
const { prepararReparo, fotosDosAtores } = require('../functions/repararIndice.js')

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

test('a entrada refeita leva a foto que o ator já tem no índice de outro dublador', async () => {
  const dubladores = [
    doc('1', { nome: 'Mauro Ramos', obras: {} }),
    doc('2', { nome: 'Outro', obras: { 'filme:5|1230': { chave: 'filme:5', atorId: 1230, atorFoto: '/goodman.jpg' } } }),
  ]
  const obras = [doc('filme:920', { chave: 'filme:920', atores: { 1230: { lista: [{ id: 1, nome: 'Mauro Ramos' }] } } })]
  const atores = { 1230: { nome: 'John Goodman', obras: { 'filme:920': { chave: 'filme:920', tipo: 'filme', id: 920, titulo: 'Carros' } } } }
  const db = { getAll: async (...refs) => refs.map((r) => ({ id: r.id, exists: Boolean(atores[r.id]), data: () => atores[r.id] })), collection: () => ({ doc: (id) => ({ id }) }) }
  const { ausentes } = encontrarOrfaos(dubladores, obras)
  const reparo = await prepararReparo(db, dubladores, { revisar: [], ausentes })
  assert.equal(reparo.prontas[0].entrada.atorFoto, '/goodman.jpg')
})

test('fotos dos atores: a mais frequente; só as entradas sem foto e com ator do TMDB; grava só a foto', () => {
  const dubladores = [
    doc('1', { obras: { 'a|10': { atorId: 10 }, 'b|11': { atorId: 11 }, 'c|mw-x': { atorId: 'mw-x' }, 'd|12': { atorId: 12, atorFoto: '/f12.jpg' } } }),
    doc('2', { obras: { 'e|10': { atorId: 10, atorFoto: '/f10.jpg' }, 'f|10': { atorId: 10, atorFoto: '/f10.jpg' }, 'g|10': { atorId: 10, atorFoto: '/velha.jpg' } } }),
  ]
  const fotos = fotosDosAtores(dubladores)
  assert.equal(fotos.get('10'), '/f10.jpg')
  const sem = entradasSemFoto(dubladores)
  assert.deepEqual(sem, [{ dubladorId: '1', chaveIndice: 'a|10', atorId: '10' }, { dubladorId: '1', chaveIndice: 'b|11', atorId: '11' }])
  assert.deepEqual(gravacoesDeFotos(sem, fotos), { 1: { obras: { 'a|10': { atorFoto: '/f10.jpg' } } } }, 'sem foto achada (11): nada vai')
  assert.deepEqual(gravacoesDeFotos(sem, new Map()), {}, 'nenhum mapa vazio é gravado')
})
