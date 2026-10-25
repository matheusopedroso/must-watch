import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ehFotoDaWiki, urlWikiReduzida } from '@/utils/fotoDaWiki'
import { origemFoto } from '@/utils/origemFoto'
import { mesclarPessoa } from '@/utils/pessoa'
import { LIMITE_LOGO, tamanhoReduzido } from '@/utils/reduzirImagem'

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

test('crédito: a cópia no Storage de uma foto da wiki continua creditando a wiki', () => {
  assert.equal(origemFoto(STORAGE, 'wiki')?.nome, 'Dublagem Wiki')
  assert.equal(origemFoto(STORAGE), null)
  assert.equal(origemFoto(STORAGE, 'manual'), null)
  const p = mesclarPessoa({ id: 'mw-x', local: true, nome: 'X', foto: null }, { foto: STORAGE, origens: { foto: 'wiki' } })
  assert.equal(p.origemFoto, 'wiki')
  assert.equal(mesclarPessoa({ id: 1, nome: 'Y', foto: '/tmdb.jpg' }, { foto: STORAGE, origens: { foto: 'wiki' } }).origemFoto, null)
})

test('tamanhoReduzido: mantém a proporção, cabe em 440×660 e nunca amplia', () => {
  assert.deepEqual(tamanhoReduzido(1000, 1500), { largura: 440, altura: 660 })
  assert.deepEqual(tamanhoReduzido(1200, 800), { largura: 440, altura: 293 })
  assert.deepEqual(tamanhoReduzido(800, 2000), { largura: 264, altura: 660 })
  assert.deepEqual(tamanhoReduzido(300, 400), { largura: 300, altura: 400 })
})

test('tamanhoReduzido: logo de estúdio cabe em 480×480, mantém a proporção', () => {
  assert.deepEqual(tamanhoReduzido(1000, 300, LIMITE_LOGO), { largura: 480, altura: 144 })
  assert.deepEqual(tamanhoReduzido(600, 600, LIMITE_LOGO), { largura: 480, altura: 480 })
  assert.deepEqual(tamanhoReduzido(200, 120, LIMITE_LOGO), { largura: 200, altura: 120 })
})
