/* Reparo do índice dos dubladores (functions/repararIndice.js): cria o que falta, tira o do ator trocado */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { planoDeReparo, montarEntradas, comReparo, prepararReparo } = require('../functions/repararIndice.js')
const { encontrarOrfaos } = require('../functions/indices.js')

const doc = (id, dados) => ({ id, data: () => dados })
const OBRA = { chave: 'serie:1418', tipo: 'serie', id: 1418, titulo: 'Sabrina, a Aprendiz de Feiticeira', poster: '/p.jpg', ano: '1996' }

// Mário Cardoso: na obra com o ator 20 (trocado), mas o índice dele ainda aponta para o 10
const dublagens = [doc('serie:1418', { chave: 'serie:1418', atores: { 20: { lista: [{ id: 7, nome: 'Mário Cardoso', foto: '/m.jpg', estudio: 'Delart' }] } } })]
const dubladoresTrocado = [doc('7', { nome: 'Mário Cardoso', obras: { 'serie:1418|10': { ...OBRA, atorId: 10, atorNome: 'Ator Errado', personagem: 'Errado', adicionadoEm: 111 } } })]
const atoresDublados = new Map([['20', { nome: 'Ator Certo', obras: { 'serie:1418': { ...OBRA, personagem: 'Salem' } } }]])

test('ator trocado: cria a entrada do ator certo (com a obra e a data antiga) e tira a errada', () => {
  const achados = encontrarOrfaos(dubladoresTrocado, dublagens)
  assert.equal(achados.revisar.length, 1)
  assert.equal(achados.ausentes.length, 1)
  const { criar, apagar } = planoDeReparo(dubladoresTrocado, achados)
  assert.deepEqual(criar.map((c) => c.chaveIndice), ['serie:1418|20'])
  assert.deepEqual(apagar, [{ dubladorId: '7', chaveIndice: 'serie:1418|10' }])
  const { prontas, semDados } = montarEntradas(criar, atoresDublados, 999)
  assert.equal(semDados, 0)
  assert.deepEqual(prontas[0].entrada, {
    ...OBRA, atorId: 20, atorNome: 'Ator Certo', atorFoto: null, personagem: 'Salem', dubladorFoto: '/m.jpg',
    estudio: 'Delart', estudios: null, temporadas: [], observacao: null, origem: null, atualizadoEm: 999,
    adicionadoEm: 111, // não vira "título novo" para quem segue o dublador
  })
  // depois do reparo, a varredura não acha mais nada
  const reparados = comReparo(dubladoresTrocado, prontas, apagar)
  const depois = encontrarOrfaos(reparados, dublagens)
  assert.deepEqual([depois.revisar.length, depois.faltando, depois.orfaos.length], [0, 0, 0])
})

test('entrada certa já existe: só tira a errada', () => {
  const dubladores = [doc('7', { nome: 'Mário Cardoso', obras: {
    'serie:1418|10': { ...OBRA, atorId: 10 },
    'serie:1418|20': { ...OBRA, atorId: 20 },
  } })]
  const achados = encontrarOrfaos(dubladores, dublagens)
  const { criar, apagar } = planoDeReparo(dubladores, achados)
  assert.equal(criar.length, 0)
  assert.deepEqual(apagar, [{ dubladorId: '7', chaveIndice: 'serie:1418|10' }])
})

test('sem dados para refazer a certa: a errada fica (a obra não some da página dele)', async () => {
  const achados = encontrarOrfaos(dubladoresTrocado, dublagens)
  // sem atoresDublados e sem a entrada errada como base, não há de onde tirar a obra
  const semBase = planoDeReparo([], achados)
  assert.equal(montarEntradas(semBase.criar, new Map()).semDados, 1)
  // pelo caminho completo (db falso sem o ator), com a errada servindo de base: cria e apaga
  const db = { collection: () => ({ doc: (id) => ({ id }) }), getAll: async () => [{ id: '20', exists: false }] }
  const r = await prepararReparo(db, dubladoresTrocado, achados)
  assert.deepEqual([r.criadas, r.apagadas, r.leituras], [1, 1, 1])
  assert.equal(r.prontas[0].entrada.titulo, OBRA.titulo) // a obra veio da entrada errada
  assert.equal(r.prontas[0].entrada.atorNome, null) // o ator, o app acerta ao salvar de novo
  // e sem nada (sem base nem ator): não cria e não apaga
  const vazio = await prepararReparo(db, [doc('7', { nome: 'X', obras: {} })], { revisar: achados.revisar, ausentes: achados.ausentes })
  assert.deepEqual([vazio.criadas, vazio.apagadas, vazio.semDados], [0, 0, 1])
})

test('faltando sem nenhuma entrada do dublador: cria o documento dele', () => {
  const achados = encontrarOrfaos([], dublagens)
  assert.equal(achados.faltando, 1)
  const { prontas } = montarEntradas(planoDeReparo([], achados).criar, atoresDublados)
  const lista = comReparo([], prontas, [])
  assert.deepEqual(lista.map((d) => [d.id, d.data().nome, Object.keys(d.data().obras)]), [['7', 'Mário Cardoso', ['serie:1418|20']]])
})
