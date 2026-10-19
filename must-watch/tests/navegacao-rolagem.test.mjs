/* Rolagem entre telas: voltar espera a página ter altura; tela nova no topo; só a query não mexe */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cabeNaPagina, rolagemEntreTelas } from '@/router/rolagem'

test('a página tem altura para a posição salva? (folga de 4px)', () => {
  assert.equal(cabeNaPagina(600, 1444, 844), true)
  assert.equal(cabeNaPagina(600, 1210, 844), false) // ainda montando: só dá para ir até 366
  assert.equal(cabeNaPagina(600, 1441, 844), true)
})

test('tela nova abre no topo; mudar só a query não rola', () => {
  assert.deepEqual(rolagemEntreTelas({ path: '/busca' }, { path: '/' }, null), { top: 0 })
  assert.equal(rolagemEntreTelas({ path: '/descobrir' }, { path: '/descobrir' }, { top: 300 }), false)
})
