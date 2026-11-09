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

test('outro papel do mesmo ator: o índice fica com o papel dele e a foto do personagem', () => {
  const FOTO = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2Fab.webp?alt=media'
  const indice = [
    doc('7', { obras: { 'serie:37854|5': { personagem: 'Nami' } } }), // a Tatiane (Nami): ganha só a foto
    doc('8', { obras: { 'serie:37854|5': { personagem: 'Nami' } } }), // o Rodrigo: é o Gonbe
    doc('9', { obras: { 'serie:37854|5': { personagem: 'Seto', personagemImagem: 'https://velha' } } }), // já certo, a foto saiu
  ]
  const obra = [doc('serie:37854', { atores: { 5: { personagem: 'Nami', lista: [
    { id: 7, nome: 'Tatiane', imagem: FOTO },
    { id: 8, nome: 'Rodrigo', observacao: 'como Gonbe' },
    { id: 9, nome: 'Renan', papel: 'Seto' },
  ] } } })]
  const c = correcoesDePersonagens(indice, obra)
  assert.deepEqual(c, [
    { dubladorId: '7', chaveIndice: 'serie:37854|5', personagemImagem: FOTO },
    { dubladorId: '8', chaveIndice: 'serie:37854|5', personagem: 'Gonbe' },
    { dubladorId: '9', chaveIndice: 'serie:37854|5', personagemImagem: null },
  ])
  const docs = comPersonagens(indice, c)
  assert.equal(docs[0].data().obras['serie:37854|5'].personagemImagem, FOTO)
  assert.equal('personagemImagem' in docs[2].data().obras['serie:37854|5'], false)
})
