/* "Em alta, com a voz de…" (functions/atoresEmAlta.js) e a leitura no app (services/firebase/indices.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { vozesDoAtor, montarAtoresEmAlta, atoresDoTrending } = require('../functions/atoresEmAlta.js')

const DOC = {
  obras: {
    'filme:1': { chave: 'filme:1', titulo: 'Antigo', ano: '2001', lista: [{ id: 10, nome: 'Voz A', foto: '/a.jpg' }] },
    'filme:2': { chave: 'filme:2', titulo: 'Novo', ano: '2024', lista: [{ id: 10, nome: 'Voz A' }, { local: 'mw-b', nome: 'Voz B' }] },
    'serie:3': { chave: 'serie:3', titulo: 'Meio', ano: '2015', lista: [{ local: 'mw-c', nome: 'Voz C' }] },
  },
}

test('vozesDoAtor: quem mais dublou primeiro, com o título mais recente de exemplo', () => {
  const vozes = vozesDoAtor(DOC)
  assert.deepEqual(vozes.map((v) => [v.id, v.obras]), [['10', 2], ['mw-b', 1], ['mw-c', 1]])
  assert.equal(vozes[0].titulo, 'Novo')
  assert.equal(vozes[0].foto, '/a.jpg')
  assert.deepEqual(vozesDoAtor({}), [])
})

test('atoresDoTrending e montarAtoresEmAlta: só atores com foto e com voz cadastrada, até 2 vozes', () => {
  const trending = atoresDoTrending([
    { id: 1, name: 'Ator Um', known_for_department: 'Acting', profile_path: '/1.jpg' },
    { id: 2, name: 'Diretora', known_for_department: 'Directing', profile_path: '/2.jpg' },
    { id: 3, name: 'Sem foto', known_for_department: 'Acting', profile_path: null },
    { id: 4, name: 'Sem dublagem', known_for_department: 'Acting', profile_path: '/4.jpg' },
  ])
  assert.deepEqual(trending.map((p) => p.id), [1, 4])
  const indice = montarAtoresEmAlta(trending, { 1: DOC }, 99)
  assert.equal(indice.atualizadoEm, 99)
  assert.deepEqual(JSON.parse(indice.dados), [[1, 'Ator Um', '/1.jpg', [['10', 'Voz A', '/a.jpg', 2, 'Novo', 'filme:2'], ['mw-b', 'Voz B', null, 1, 'Novo', 'filme:2']]]])
})

test('lerAtoresEmAlta: o documento vira objetos para a tela', async () => {
  const { lerAtoresEmAlta } = await import('../src/services/firebase/indices.js')
  const doc = montarAtoresEmAlta([{ id: 1, name: 'Ator Um', profile_path: '/1.jpg' }], { 1: DOC })
  const [ator] = lerAtoresEmAlta(doc)
  assert.equal(ator.nome, 'Ator Um')
  assert.deepEqual(ator.vozes[0], { id: '10', nome: 'Voz A', foto: '/a.jpg', obras: 2, titulo: 'Novo', chave: 'filme:2' })
  assert.deepEqual(lerAtoresEmAlta(null), [])
  assert.deepEqual(lerAtoresEmAlta({ dados: '{quebrado' }), [])
})
