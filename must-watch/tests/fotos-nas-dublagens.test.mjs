/* A foto dos dubladores só do app nas obras e no índice (rotina: functions/fotosNasDublagens.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { correcoesDeFotos } = require('../functions/fotosNasDublagens.js')

const doc = (id, dados) => ({ id, data: () => dados })
const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/x/o/pessoas%2Fmw-izabel-lira.webp?alt=media&v=1'

test('a foto do complemento entra na obra e no índice de quem é só do app; o resto fica como está', () => {
  const fotos = new Map([['mw-izabel-lira', STORAGE], ['mw-ja-certa', 'https://x/certa.webp']])
  const dublagens = [doc('filme:1', { atores: {
    10: { lista: [{ local: 'mw-izabel-lira', nome: 'Izabel Lira', foto: 'https://static.wikia.nocookie.net/x.jpg' }, { id: 77, nome: 'Do TMDB', foto: '/a.jpg' }] },
    11: { lista: [{ nome: 'Ja Certa', foto: 'https://x/certa.webp' }] }, // id pelo nome: mw-ja-certa, já igual
    12: { lista: [{ nome: 'Sem Foto Nenhuma' }] },
  } })]
  const dubladores = [doc('mw-izabel-lira', { foto: 'https://static.wikia.nocookie.net/x.jpg' }), doc('mw-ja-certa', { foto: 'https://x/certa.webp' }), doc('77', { foto: '/a.jpg' })]
  const { obras, indices } = correcoesDeFotos(dublagens, dubladores, fotos)
  assert.equal(obras.length, 1)
  assert.equal(obras[0].atorId, '10')
  assert.equal(obras[0].lista[0].foto, STORAGE)
  assert.deepEqual(obras[0].lista[1], { id: 77, nome: 'Do TMDB', foto: '/a.jpg' })
  assert.deepEqual(indices, [{ id: 'mw-izabel-lira', foto: STORAGE }])
})

test('dublador do TMDB sem foto na obra ganha a do complemento; com foto, fica a dele', () => {
  const fotos = new Map([['4596769', 'https://x/gabriel.webp'], ['77', 'https://x/outra.webp']])
  const dublagens = [doc('filme:2', { atores: { 1: { lista: [{ id: 4596769, nome: 'Gabriel Bueno' }, { id: 77, nome: 'Com Foto', foto: '/tmdb.jpg' }] } } })]
  const { obras } = correcoesDeFotos(dublagens, [], fotos)
  assert.equal(obras[0].lista[0].foto, 'https://x/gabriel.webp')
  assert.equal(obras[0].lista[1].foto, '/tmdb.jpg')
})
