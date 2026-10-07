import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  limparNomeEstudio, slugEstudio, idVinculo, nomesEstudios,
  vinculoDe, vinculosDoDublador, mudancasDeVinculos,
} = require('../functions/vinculos.js')

const entrada = (extra = {}) => ({
  chave: 'filme:603', tipo: 'filme', id: 603, titulo: 'Matrix', poster: '/p.jpg', ano: '1999',
  atorId: 6384, atorNome: 'Keanu Reeves', atorFoto: '/k.jpg', personagem: 'Neo',
  dubladorFoto: '/d.jpg', estudio: 'Delart - RJ', estudios: null, temporadas: [],
  origem: 'wiki', atualizadoEm: 1000, ...extra,
})
const dublador = (obras, extra = {}) => ({ nome: 'Guilherme Briggs', obras, ...extra })

test('limparNomeEstudio tira UF, wikilinks e descarta lixo', () => {
  assert.equal(limparNomeEstudio('Delart - RJ'), 'Delart')
  assert.equal(limparNomeEstudio('[[Álamo|Estúdio Álamo]]'), 'Álamo')
  assert.equal(limparNomeEstudio('São Paulo'), null)
  assert.equal(limparNomeEstudio('?'), null)
  assert.equal(limparNomeEstudio(''), null)
})

test('slugEstudio e idVinculo', () => {
  assert.equal(slugEstudio('Álamo Dublagem'), 'alamo-dublagem')
  assert.equal(idVinculo('filme:603|6384', '123'), 'filme:603|6384|123')
  assert.ok(!idVinculo('a/b|1', 'mw-x').includes('/'))
})

test('nomesEstudios junta principal e por temporada sem repetir', () => {
  const nomes = nomesEstudios({ estudio: 'Delart - RJ', estudios: [{ nome: 'Delart' }, 'Som de Vera Cruz', { nome: 'SP' }] })
  assert.deepEqual(nomes, ['Delart', 'Som de Vera Cruz'])
})

test('vinculoDe monta o documento e ignora entrada inválida', () => {
  const v = vinculoDe('123', dublador({}), 'filme:603|6384', entrada())
  assert.equal(v.obraChave, 'filme:603')
  assert.equal(v.dubladorId, '123')
  assert.equal(v.dubladorNome, 'Guilherme Briggs')
  assert.equal(v.atorId, 6384)
  assert.equal(v.estudio, 'Delart')
  assert.deepEqual(v.estudios, ['delart'])
  assert.equal(v.ano, '1999')
  assert.equal(vinculoDe('123', dublador({}), 'x', { titulo: 'sem chave' }), null)
  assert.equal(vinculoDe('123', dublador({}), 'x', null), null)
})

test('vinculoDe usa a foto do dublador quando a entrada não tem', () => {
  const v = vinculoDe('123', dublador({}, { foto: '/perfil.jpg' }), 'k', entrada({ dubladorFoto: null }))
  assert.equal(v.dubladorFoto, '/perfil.jpg')
})

test('vinculosDoDublador gera um por entrada válida', () => {
  const lista = vinculosDoDublador('123', dublador({
    'filme:603|6384': entrada(),
    'serie:1|2': entrada({ chave: 'serie:1', tipo: 'serie', atorId: 2 }),
    'quebrada|3': { titulo: 'sem chave' },
  }))
  assert.deepEqual(lista.map((v) => v.id), ['filme:603|6384|123', 'serie:1|2|123'])
  assert.equal(lista[1].dados.tipo, 'serie')
})

test('mudancasDeVinculos grava só o que mudou e apaga o que saiu', () => {
  const antes = dublador({ a: entrada(), b: entrada({ chave: 'filme:2' }) })
  const depois = dublador({ a: entrada(), c: entrada({ chave: 'filme:3' }) })
  const m = mudancasDeVinculos('9', antes, depois)
  assert.deepEqual(m.gravar.map((g) => g.id), ['c|9'])
  assert.deepEqual(m.apagar, ['b|9'])
})

test('mudancasDeVinculos detecta entrada alterada', () => {
  const antes = dublador({ a: entrada() })
  const depois = dublador({ a: entrada({ personagem: 'Thomas Anderson' }) })
  assert.deepEqual(mudancasDeVinculos('9', antes, depois).gravar.map((g) => g.id), ['a|9'])
})

test('mudancasDeVinculos regrava tudo quando nome ou foto do dublador muda', () => {
  const obras = { a: entrada(), b: entrada({ chave: 'filme:2' }) }
  assert.equal(mudancasDeVinculos('9', dublador(obras), dublador(obras, { nome: 'Outro' })).gravar.length, 2)
  assert.equal(mudancasDeVinculos('9', dublador(obras), dublador(obras, { foto: '/n.jpg' })).gravar.length, 2)
  assert.equal(mudancasDeVinculos('9', dublador(obras), dublador(obras)).gravar.length, 0)
})

test('mudancasDeVinculos: criação e exclusão do dublador', () => {
  const doc = dublador({ a: entrada(), b: entrada({ chave: 'filme:2' }) })
  assert.equal(mudancasDeVinculos('9', null, doc).gravar.length, 2)
  const apagado = mudancasDeVinculos('9', doc, null)
  assert.deepEqual(apagado, { gravar: [], apagar: ['a|9', 'b|9'] })
})
