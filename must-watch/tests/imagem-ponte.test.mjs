import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { caminhoDaImagem } = require('../functions/imagemProxy.js')

test('caminho de imagem do TMDB passa', () => {
  assert.equal(caminhoDaImagem('/img/t/p/w1280/abc123DEF456.jpg'), '/t/p/w1280/abc123DEF456.jpg')
  assert.equal(caminhoDaImagem('/t/p/original/abc123DEF456.png'), '/t/p/original/abc123DEF456.png')
  assert.equal(caminhoDaImagem('/img/t/p/h632/abc123DEF456.webp'), '/t/p/h632/abc123DEF456.webp')
})

test('NÃO é um proxy aberto: nada que não seja imagem do TMDB entra', () => {
  const recusados = [
    '/img/http://exemplo.com/foto.jpg',
    '/img//exemplo.com/foto.jpg',
    '/img/t/p/w500/../../../etc/passwd',
    '/img/t/p/w500/abc/../../outro.jpg',
    '/img/t/p/w500/abc123DEF456.exe',
    '/img/t/p/w500/abc123DEF456.html',
    '/img/t/p/tamanho-inventado/abc123DEF456.jpg',
    '/img/t/p/w500/curto.jpg',
    '/img/outra-coisa/w500/abc123DEF456.jpg',
    '/img/t/p/w500/abc123DEF456.jpg?x=1&y=2',
    '',
    null,
  ]
  for (const caminho of recusados) {
    assert.equal(caminhoDaImagem(caminho), null, `devia recusar: ${caminho}`)
  }
})

test('o prefixo /img é tirado uma vez só (nada de caminho dobrado)', () => {
  assert.equal(caminhoDaImagem('/img/img/t/p/w500/abc123DEF456.jpg'), null)
})

test('nome muito comprido não passa (teto de tamanho)', () => {
  assert.equal(caminhoDaImagem(`/img/t/p/w500/${'a'.repeat(70)}.jpg`), null)
})
