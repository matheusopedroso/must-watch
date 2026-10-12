/* Sugestões da Início: atalhos de gênero, contador de filtros e avisos (utils/sugestoes.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  GENEROS_FILMES_RAPIDOS, avisoJaVi, avisoSemSorteios, contarFiltros, generoAtivo, generosDoAtalho, generosRapidos,
  momentoAlternado, rotuloDoTipo,
} from '@/utils/sugestoes'

test('generosRapidos: na ordem dos atalhos, sem os que o catálogo não tem', () => {
  const catalogo = [{ id: 18, nome: 'Drama' }, { id: 28, nome: 'Ação' }, { id: 99, nome: 'Doc' }, { id: 27, nome: 'Terror' }]
  assert.deepEqual(generosRapidos(catalogo).map((g) => g.id), [28, 18, 27])
  assert.deepEqual(generosRapidos(null), [])
  assert.equal(GENEROS_FILMES_RAPIDOS.length, 6)
})

test('generoAtivo: "Todos" sem gênero; atalho só quando é o único', () => {
  assert.equal(generoAtivo([], null), true)
  assert.equal(generoAtivo(undefined, null), true)
  assert.equal(generoAtivo([28], null), false)
  assert.equal(generoAtivo([28], 28), true)
  assert.equal(generoAtivo([28, 18], 28), false) // veio do modal de Filtros
  assert.deepEqual(generosDoAtalho(null), [])
  assert.deepEqual(generosDoAtalho(35), [35])
})

test('contarFiltros, tipo e momento', () => {
  assert.equal(contarFiltros(0, 'sugestao'), 0)
  assert.equal(contarFiltros(2, 'sugestao'), 2)
  assert.equal(contarFiltros(1, 'aclamados'), 2)
  assert.equal(contarFiltros(undefined, 'sugestao'), 0)
  assert.equal(rotuloDoTipo('TODOS'), 'Todos')
  assert.equal(rotuloDoTipo('TV'), 'TV')
  assert.equal(momentoAlternado(null, 'leve'), 'leve')
  assert.equal(momentoAlternado('leve', 'leve'), null)
  assert.equal(momentoAlternado('leve', 'familia'), 'familia')
})

test('avisos', () => {
  assert.equal(avisoJaVi('Duna'), '“Duna” foi para Assistidos ✓')
  assert.equal(avisoJaVi('Duna', false), '“Duna” foi para Assistidos ✓ (sem outro título para pôr no lugar)')
  assert.match(avisoSemSorteios(5), /^Você já sorteou 5 vezes hoje\./)
})
