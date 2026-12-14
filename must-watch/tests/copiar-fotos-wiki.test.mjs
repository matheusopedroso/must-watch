/* Cópia das imagens da wiki para o Storage (scripts/copiarFotosWiki.cjs): as partes sem banco */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const m = require('../scripts/copiarFotosWiki.cjs')
const { correcoesDeFotos } = require('../functions/fotosNasDublagens.js')

const WIKI = 'https://static.wikia.nocookie.net/dublagem/images/a/ab/Luffy.png/revision/latest?cb=1&path-prefix=pt-br'
const doc = (id, dados) => ({ id, data: () => dados })

test('caminhos no Storage: os mesmos do app; personagem pelo arquivo da wiki (a mesma imagem vira um arquivo só)', () => {
  assert.equal(m.caminhoPessoa('mw-julia-paciello'), 'pessoas/mw-julia-paciello.webp')
  assert.equal(m.caminhoEstudio('unidub'), 'estudios/unidub.webp')
  const a = m.caminhoPersonagem(WIKI)
  assert.match(a, /^personagens\/[0-9a-f]{20}\.webp$/)
  assert.equal(m.caminhoPersonagem(WIKI.replace('/revision/latest', '/revision/latest/scale-to-width-down/120')), a)
})

test('o link de download segue o formato do getDownloadURL', () => {
  assert.equal(
    m.linkDeDownload('b.app', 'pessoas/mw-x.webp', 'tok', 5),
    'https://firebasestorage.googleapis.com/v0/b/b.app/o/pessoas%2Fmw-x.webp?alt=media&token=tok&v=5',
  )
  assert.equal(m.urlWikiReduzida(WIKI), 'https://static.wikia.nocookie.net/dublagem/images/a/ab/Luffy.png/revision/latest/scale-to-width-down/512?cb=1&path-prefix=pt-br')
})

test('imagens de personagem: só as da wiki, sem repetir; a troca muda só as listas com cópia', () => {
  const dublagens = [
    doc('serie:1', { atores: { 1: { lista: [{ nome: 'A', imagem: WIKI }, { nome: 'B', imagem: null }] }, 2: { lista: [{ nome: 'C', imagem: 'https://firebasestorage.googleapis.com/x' }] } } }),
    doc('serie:2', { atores: { 9: { lista: [{ nome: 'D', imagem: WIKI }] } } }),
  ]
  const mapa = m.imagensDePersonagens(dublagens)
  assert.deepEqual([...mapa.keys()], [WIKI])
  assert.deepEqual(mapa.get(WIKI), [{ docId: 'serie:1', atorId: '1' }, { docId: 'serie:2', atorId: '9' }])
  const trocas = m.trocasDePersonagens(dublagens, new Map([[WIKI, 'https://nosso/l.webp']]))
  assert.equal(trocas.length, 2)
  assert.deepEqual(trocas[0].lista, [{ nome: 'A', imagem: 'https://nosso/l.webp' }, { nome: 'B', imagem: null }])
  assert.deepEqual(m.trocasDePersonagens(dublagens, new Map()), [])
})

test('o índice de estúdios troca o link em qualquer profundidade, sem mexer no resto', () => {
  const data = new Date(1)
  const r = m.trocarTextos({ itens: [{ id: 'x', logo: WIKI, n: 2 }], em: data }, new Map([[WIKI, 'novo']]))
  assert.deepEqual(r.itens, [{ id: 'x', logo: 'novo', n: 2 }])
  assert.equal(r.em, data)
})

test('fotos nas obras: dublador do TMDB com o link da wiki na obra ou no índice ganha a cópia', () => {
  const fotos = new Map([['55', 'https://nosso/55.webp']])
  const dublagens = [doc('filme:1', { atores: { 1: { lista: [{ id: 55, nome: 'X', foto: 'https://static.wikia.nocookie.net/x.jpg' }] } } })]
  const dubladores = [doc('55', { foto: 'https://static.wikia.nocookie.net/x.jpg' }), doc('56', { foto: '/tmdb.jpg' })]
  const { obras, indices } = correcoesDeFotos(dublagens, dubladores, fotos)
  assert.equal(obras[0].lista[0].foto, 'https://nosso/55.webp')
  assert.deepEqual(indices, [{ id: '55', foto: 'https://nosso/55.webp' }])
})

// ---- dez/2026: a passada incremental e a cópia que já está no Storage ----
test('a cópia de personagem que já está no Storage volta com o link dela (sem baixar da wiki de novo)', async () => {
  const bucket = (meta) => ({ name: 'b', file: () => ({ getMetadata: async () => { if (!meta) throw new Error('No such object'); return [meta] } }) })
  const link = await m.linkDaCopia(bucket({ generation: '77', metadata: { firebaseStorageDownloadTokens: 'tok1,tok2' } }), 'personagens/abc.webp')
  assert.equal(link, 'https://firebasestorage.googleapis.com/v0/b/b/o/personagens%2Fabc.webp?alt=media&token=tok1&v=77')
  assert.equal(await m.linkDaCopia(bucket(null), 'personagens/x.webp'), null)
  // sem token (enviado por fora do app): não dá para montar o link, copia de novo
  assert.equal(await m.linkDaCopia(bucket({ metadata: {} }), 'personagens/y.webp'), null)
  assert.equal(m.DIAS_DA_COMPLETA, 28)
})
