import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textoDoAnuncio } from '../src/utils/anuncioPagina.js'

test('o anúncio da página nova: o título sem o nome do app', () => {
  assert.equal(textoDoAnuncio('Duna (2021) | Must Watch'), 'Duna (2021)')
  assert.equal(textoDoAnuncio('Ajustes — Must Watch'), 'Ajustes')
  assert.equal(textoDoAnuncio('Must Watch'), 'Must Watch')
  assert.equal(textoDoAnuncio(''), 'Must Watch')
})
