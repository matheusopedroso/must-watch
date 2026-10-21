/* Trailer dublado pelo YouTube (functions/trailerDublado.js): qual vídeo serve e qual não */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { escolherTrailerDublado, chaveValida } = require('../functions/trailerDublado.js')

const video = (id, title, channelTitle = 'Canal Qualquer') => ({ id: { videoId: id }, snippet: { title, channelTitle } })
const OBRA = { titulo: 'A Hora do Rush', tituloOriginal: 'Rush Hour', ano: '1998' }

test('escolherTrailerDublado: precisa ser dublado, ter o nome e não ser paródia/fandub', () => {
  assert.equal(escolherTrailerDublado([video('a', 'A Hora do Rush - Trailer Legendado')], OBRA), null)
  assert.equal(escolherTrailerDublado([video('b', 'Trailer dublado oficial | Outro Filme')], OBRA), null)
  assert.equal(escolherTrailerDublado([video('c', 'A Hora do Rush trailer dublado FANDUB')], OBRA), null)
  assert.equal(escolherTrailerDublado([video('d', 'A Hora do Rush (1998) - Dublagem clássica react')], OBRA), null)
  // Portugal nunca
  assert.equal(escolherTrailerDublado([video('pt', 'A Hora do Rush | Trailer Dublado PT-PT (Portugal)')], OBRA), null)
  assert.deepEqual(escolherTrailerDublado([video('e', 'Rush Hour - Trailer Dublado')], OBRA), { videoId: 'e', titulo: 'Rush Hour - Trailer Dublado', canal: 'Canal Qualquer' })
})

test('escolherTrailerDublado: canal oficial e "oficial" no nome ganham', () => {
  const escolhido = escolherTrailerDublado([
    video('fa', 'A Hora do Rush trailer dublado'),
    video('of', 'A Hora do Rush | Trailer Oficial Dublado', 'Warner Bros. Pictures Brasil'),
    video('tz', 'A Hora do Rush teaser dublado 1998'),
  ], OBRA)
  assert.equal(escolhido.videoId, 'of')
  assert.equal(escolherTrailerDublado([], OBRA), null)
})

test('chaveValida e regras: trailersDublados/ só no servidor', () => {
  assert.equal(chaveValida('filme:603'), true)
  assert.equal(chaveValida('serie:1399'), true)
  assert.equal(chaveValida('filme:../x'), false)
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  assert.doesNotMatch(regras, /match \/trailersDublados/)
})

test('valido: o colado pelo admin nunca vence; o automático vence (90 dias achou, 21 não achou)', async () => {
  const { valido } = require('../functions/trailerDublado.js')
  const DIA = 864e5
  const agora = 1000 * DIA
  assert.equal(valido({ videoId: 'x', manual: true, em: 0 }, agora), true)
  assert.equal(valido({ videoId: 'x', em: agora - 89 * DIA }, agora), true)
  assert.equal(valido({ videoId: 'x', em: agora - 91 * DIA }, agora), false)
  assert.equal(valido({ videoId: null, em: agora - 22 * DIA }, agora), false)
  assert.equal(valido(undefined, agora), false)
})
