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

test('link com âncora (/sobre#dados): rola até a seção quando ela existir; sem ela, o topo', async () => {
  const antes = { window: globalThis.window, document: globalThis.document, performance: globalThis.performance, raf: globalThis.requestAnimationFrame }
  let existe = false
  globalThis.window = {}
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 1)
  globalThis.document = { querySelector: (s) => (existe && s === '#dados' ? {} : null) }
  try {
    setTimeout(() => { existe = true }, 10) // a tela ainda está montando
    assert.deepEqual(await rolagemEntreTelas({ path: '/sobre', hash: '#dados' }, { path: '/titulo/filme/1' }, null), { el: '#dados', top: 96 })
    existe = false
    globalThis.performance = { now: (() => { let t = 0; return () => (t += 500) })() } // passa da espera
    assert.deepEqual(await rolagemEntreTelas({ path: '/sobre', hash: '#nada' }, { path: '/' }, null), { top: 0 })
  } finally {
    Object.assign(globalThis, { window: antes.window, document: antes.document, performance: antes.performance, requestAnimationFrame: antes.raf })
  }
})
