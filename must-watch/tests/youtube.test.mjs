import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { idDoVideoYoutube } from '../src/utils/youtube.js'

const require = createRequire(import.meta.url)
const gerado = require('../functions/gerado/dublagem.cjs')

const CASOS = [
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ['youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'dQw4w9WgXcQ'],
  ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
  ['https://m.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ['https://www.youtube.com/live/dQw4w9WgXcQ?feature=share', 'dQw4w9WgXcQ'],
  ['  dQw4w9WgXcQ  ', 'dQw4w9WgXcQ'],
  ['https://vimeo.com/123456', null],
  ['https://www.youtube.com/watch?v=curto', null],
  ['https://youtube.com.golpe.com/watch?v=dQw4w9WgXcQ', null],
  ['', null],
]

test('idDoVideoYoutube: os formatos de link do YouTube; o resto, null (no app e no servidor)', () => {
  for (const [entrada, esperado] of CASOS) {
    assert.equal(idDoVideoYoutube(entrada), esperado, entrada)
    assert.equal(gerado.idDoVideoYoutube(entrada), esperado, `servidor: ${entrada}`)
  }
})
