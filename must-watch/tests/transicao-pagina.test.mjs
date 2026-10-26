/* A troca de página nas telas de título (utils/transicaoPagina.js): quando anima */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trocaAnimada } from '@/utils/transicaoPagina'

const r = (name, path) => ({ name, path })

test('anima indo para o título e voltando dele', () => {
  assert.equal(trocaAnimada(r('detalhes', '/titulo/filme/1'), r('home', '/')), true)
  assert.equal(trocaAnimada(r('busca', '/busca'), r('detalhes', '/titulo/filme/1')), true)
  assert.equal(trocaAnimada(r('temporada', '/serie/1/temporada/1'), r('detalhes', '/titulo/serie/1')), true)
  assert.equal(trocaAnimada(r('episodio', '/episodio/1/1/2'), r('episodio', '/episodio/1/1/1')), true)
  // de um título para outro (os "Títulos que você pode gostar"): antes era um corte seco
  assert.equal(trocaAnimada(r('detalhes', '/titulo/filme/2'), r('detalhes', '/titulo/filme/1')), true)
})

test('não anima: a primeira abertura, só o ?parâmetro mudando ou telas sem título', () => {
  assert.equal(trocaAnimada(r('detalhes', '/titulo/filme/1'), { name: undefined, path: '/' }), false)
  assert.equal(trocaAnimada(r('detalhes', '/titulo/filme/1'), r('detalhes', '/titulo/filme/1')), false)
  assert.equal(trocaAnimada(r('busca', '/busca'), r('home', '/')), false)
  assert.equal(trocaAnimada(null, r('home', '/')), false)
})
