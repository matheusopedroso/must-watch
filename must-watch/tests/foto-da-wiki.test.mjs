import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { ehFotoDaWiki, origemDaPonte, urlWikiReduzida } from '@/utils/fotoDaWiki'
import { origemFoto } from '@/utils/origemFoto'
import { mesclarPessoa } from '@/utils/pessoa'
import { caminhoPelaPonte } from '@/utils/imagemPonte'

const require = createRequire(import.meta.url)
const { origemDaImagem } = require('../functions/imagemProxy.js')

const WIKI = 'https://static.wikia.nocookie.net/dublagem/images/a/ab/Guilherme_Briggs.jpg/revision/latest?cb=20200101&path-prefix=pt-br'
const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/x.appspot.com/o/pessoas%2F123.webp?alt=media&token=t&v=1'

test('ehFotoDaWiki: só o servidor de imagens da wiki', () => {
  assert.equal(ehFotoDaWiki(WIKI), true)
  assert.equal(ehFotoDaWiki(STORAGE), false)
  assert.equal(ehFotoDaWiki('/abc.jpg'), false)
  assert.equal(ehFotoDaWiki(''), false)
  assert.equal(ehFotoDaWiki(null), false)
})

test('urlWikiReduzida: pede a versão de 512px e mantém cb e path-prefix', () => {
  assert.equal(urlWikiReduzida(WIKI),
    'https://static.wikia.nocookie.net/dublagem/images/a/ab/Guilherme_Briggs.jpg/revision/latest/scale-to-width-down/512?cb=20200101&path-prefix=pt-br')
  assert.equal(urlWikiReduzida('https://static.wikia.nocookie.net/dublagem/images/a/ab/X.png'),
    'https://static.wikia.nocookie.net/dublagem/images/a/ab/X.png/revision/latest/scale-to-width-down/512')
  assert.equal(urlWikiReduzida('https://static.wikia.nocookie.net/dublagem/images/a/ab/X.jpg/revision/latest/scale-to-width-down/300'),
    'https://static.wikia.nocookie.net/dublagem/images/a/ab/X.jpg/revision/latest/scale-to-width-down/512')
  assert.equal(urlWikiReduzida(STORAGE), null)
})

test('a versão reduzida passa pela ponte de imagens (functions/imagemProxy.js)', () => {
  const ponte = new URL(caminhoPelaPonte(urlWikiReduzida(WIKI), 'https://mustwatch.com.br'))
  const origem = origemDaImagem(ponte.pathname, Object.fromEntries(ponte.searchParams))
  assert.equal(origem?.tipo, 'wiki')
})

test('origemDaPonte: rodando local usa o site publicado', () => {
  assert.equal(origemDaPonte('http://localhost:5173'), 'https://mustwatch.com.br')
  assert.equal(origemDaPonte('https://mustwatch.com.br'), 'https://mustwatch.com.br')
})

test('crédito: a cópia no Storage de uma foto da wiki continua creditando a wiki', () => {
  assert.equal(origemFoto(STORAGE, 'wiki')?.nome, 'Dublagem Wiki')
  assert.equal(origemFoto(STORAGE), null)
  assert.equal(origemFoto(STORAGE, 'manual'), null)
  const p = mesclarPessoa({ id: 'mw-x', local: true, nome: 'X', foto: null }, { foto: STORAGE, origens: { foto: 'wiki' } })
  assert.equal(p.origemFoto, 'wiki')
  assert.equal(mesclarPessoa({ id: 1, nome: 'Y', foto: '/tmdb.jpg' }, { foto: STORAGE, origens: { foto: 'wiki' } }).origemFoto, null)
})
