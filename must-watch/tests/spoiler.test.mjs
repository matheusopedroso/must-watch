import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chaveDoSpoiler, escondeSpoiler } from '../src/utils/spoiler.js'
import { escondeSpoilers } from '../src/utils/aparencia.js'

test('esconde o episódio não visto de uma série que você começou', () => {
  assert.equal(escondeSpoiler({ ligado: true, comecou: true }), true)
})

test('não esconde: visto, revelado, série não começada, vista inteira à mão ou escudo desligado', () => {
  const base = { ligado: true, comecou: true }
  assert.equal(escondeSpoiler({ ...base, visto: true }), false)
  assert.equal(escondeSpoiler({ ...base, revelado: true }), false)
  assert.equal(escondeSpoiler({ ...base, comecou: false }), false)
  assert.equal(escondeSpoiler({ ...base, serieVista: true }), false)
  assert.equal(escondeSpoiler({ ...base, ligado: false }), false)
  assert.equal(escondeSpoiler(), false)
})

test('a chave do episódio e o ajuste (ligado por padrão; valor estranho = ligado)', () => {
  assert.equal(chaveDoSpoiler('serie:1399', 1, 3), 'serie:1399:s1e3')
  assert.equal(escondeSpoilers({}), true)
  assert.equal(escondeSpoilers(null), true)
  assert.equal(escondeSpoilers({ semSpoiler: 'sim' }), true)
  assert.equal(escondeSpoilers({ semSpoiler: false }), false)
})
