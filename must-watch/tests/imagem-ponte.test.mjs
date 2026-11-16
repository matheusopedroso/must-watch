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

test('wiki e Storage também passam pela ponte (o canvas não recebe CORS deles)', async () => {
  const { origemDaImagem } = require('../functions/imagemProxy.js')
  assert.deepEqual(origemDaImagem('/img/wiki/dublagem/images/a/ab/Glauco_Marques.jpg/revision/latest', { cb: '20200101', 'path-prefix': 'pt-br', x: 'fora' }),
    { tipo: 'wiki', url: 'https://static.wikia.nocookie.net/dublagem/images/a/ab/Glauco_Marques.jpg/revision/latest?cb=20200101&path-prefix=pt-br' })
  assert.deepEqual(origemDaImagem('/img/wiki/dublagem/images/0/0b/Foto%20(2).png/revision/latest/scale-to-width-down/300'),
    { tipo: 'wiki', url: 'https://static.wikia.nocookie.net/dublagem/images/0/0b/Foto%20(2).png/revision/latest/scale-to-width-down/300' })
  assert.deepEqual(origemDaImagem('/img/fs/pessoas/1234.webp'), { tipo: 'fs', objeto: 'pessoas/1234.webp' })
  assert.deepEqual(origemDaImagem('/img/fs/previas/ator/mw-glauco.jpg'), { tipo: 'fs', objeto: 'previas/ator/mw-glauco.jpg' })
  assert.deepEqual(origemDaImagem('/img/fs/personagens/c72e63fba412c507a035.webp'), { tipo: 'fs', objeto: 'personagens/c72e63fba412c507a035.webp' })
  assert.deepEqual(origemDaImagem('/img/t/p/w342/abc123DEF456.jpg'), { tipo: 'tmdb', caminho: '/t/p/w342/abc123DEF456.jpg' })
  for (const recusado of [
    '/img/wiki/dublagem/images/a/ab/../../x.jpg',
    '/img/wiki/dublagem/outra/a/ab/x.jpg',
    '/img/wiki/dublagem/images/a/ab/x.exe',
    '/img/wiki//evil.com/x.jpg',
    '/img/fs/pessoas/1234.jpg',
    '/img/fs/outra/1234.webp',
    '/img/fs/pessoas/../segredo.webp',
    '/img/fs/previas/ator/x.webp',
  ]) assert.equal(origemDaImagem(recusado), null, `devia recusar: ${recusado}`)
})

test('o app troca o endereço de cada origem pelo da ponte; o resto vai direto', async () => {
  const { caminhoPelaPonte } = await import('@/utils/imagemPonte')
  const O = 'https://mustwatch.com.br'
  assert.equal(caminhoPelaPonte('https://image.tmdb.org/t/p/w342/abc123DEF456.jpg', O), `${O}/img/t/p/w342/abc123DEF456.jpg`)
  assert.equal(caminhoPelaPonte('https://static.wikia.nocookie.net/dublagem/images/a/ab/Glauco.jpg/revision/latest?cb=123&x=1', O), `${O}/img/wiki/dublagem/images/a/ab/Glauco.jpg/revision/latest?cb=123`)
  assert.equal(caminhoPelaPonte('https://firebasestorage.googleapis.com/v0/b/mw.appspot.com/o/pessoas%2F4321.webp?alt=media&token=abc&v=99', O), `${O}/img/fs/pessoas/4321.webp?v=99`)
  assert.equal(caminhoPelaPonte('https://firebasestorage.googleapis.com/v0/b/mw.appspot.com/o/personagens%2Fc72e63fba412c507a035.webp?alt=media&token=abc', O), `${O}/img/fs/personagens/c72e63fba412c507a035.webp`)
  assert.equal(caminhoPelaPonte('https://firebasestorage.googleapis.com/v0/b/mw.appspot.com/o/outra%2Fx.webp?alt=media', O), null)
  assert.equal(caminhoPelaPonte('https://exemplo.com/foto.jpg', O), null)
  assert.equal(caminhoPelaPonte(`${O}/must-watch-logo-600.png`, O), null)
  assert.equal(caminhoPelaPonte('não é url', O), null)
})

test('urlCompletaDoTmdb: o caminho curto do TMDB vira o endereço; o resto passa intacto', async () => {
  const { urlCompletaDoTmdb } = await import('@/utils/imagemPonte')
  assert.equal(urlCompletaDoTmdb('/udDclJoHjfjb8Ekgsd4FDteOkCU.jpg'), 'https://image.tmdb.org/t/p/w500/udDclJoHjfjb8Ekgsd4FDteOkCU.jpg')
  assert.equal(urlCompletaDoTmdb('/must-watch-logo-600.png'), '/must-watch-logo-600.png', 'o logo do app')
  assert.equal(urlCompletaDoTmdb('/img/fs/pessoas/1.webp'), '/img/fs/pessoas/1.webp')
  assert.equal(urlCompletaDoTmdb('https://image.tmdb.org/t/p/w185/abc.jpg'), 'https://image.tmdb.org/t/p/w185/abc.jpg')
  assert.equal(urlCompletaDoTmdb(null), null)
})
