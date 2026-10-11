import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { LIMITES } from '../src/utils/planos.js'

const require = createRequire(import.meta.url)
const { MINUTOS_ENTRE_SINCRONIZACOES, esperaRestante, minutosEntreSincronizacoes, planoDoPedido } = require('../functions/planos.js')

const AGORA = Date.UTC(2026, 9, 11, 12, 0, 0)
const minutosAtras = (n) => AGORA - n * 60_000

test('as duas tabelas batem — servidor e cliente não podem divergir', () => {
  for (const [plano, limites] of Object.entries(LIMITES)) {
    assert.equal(
      MINUTOS_ENTRE_SINCRONIZACOES[plano], limites.traktMinutos,
      `${plano}: functions/planos.js diz ${MINUTOS_ENTRE_SINCRONIZACOES[plano]} e src/utils/planos.js diz ${limites.traktMinutos}`,
    )
  }
  assert.deepEqual(Object.keys(MINUTOS_ENTRE_SINCRONIZACOES).sort(), Object.keys(LIMITES).sort())
})

test('nunca sincronizou: pode agora', () => {
  assert.equal(esperaRestante('gratis', 0, AGORA), 0)
  assert.equal(esperaRestante('gratis', null, AGORA), 0)
  assert.equal(esperaRestante('gratis', undefined, AGORA), 0)
})

test('grátis espera uma hora; pro, quinze minutos; cinéfilo, cinco', () => {
  assert.equal(esperaRestante('gratis', minutosAtras(10), AGORA), 50)
  assert.equal(esperaRestante('pro', minutosAtras(10), AGORA), 5)
  assert.equal(esperaRestante('cinefilo', minutosAtras(10), AGORA), 0)
})

test('na janela exata, já liberou', () => {
  assert.equal(esperaRestante('gratis', minutosAtras(60), AGORA), 0)
  assert.equal(esperaRestante('gratis', minutosAtras(61), AGORA), 0)
  assert.equal(esperaRestante('gratis', minutosAtras(59), AGORA), 1, 'falta menos de um minuto: arredonda para 1')
})

test('plano inventado é tratado como grátis (claim adulterada não vira passe livre)', () => {
  assert.equal(minutosEntreSincronizacoes('imperador'), MINUTOS_ENTRE_SINCRONIZACOES.gratis)
  assert.equal(esperaRestante('imperador', minutosAtras(10), AGORA), 50)
})

test('o plano vem do token, e só dele', () => {
  assert.equal(planoDoPedido({ auth: { token: { plano: 'pro' } } }), 'pro')
  assert.equal(planoDoPedido({ auth: { token: {} } }), 'gratis')
  assert.equal(planoDoPedido({}), 'gratis')
  assert.equal(planoDoPedido({ auth: { token: { plano: 'imperador' } } }), 'gratis')
  assert.equal(planoDoPedido({ auth: { token: { admin: true } } }), 'cinefilo')
})

test('o que o app manda no corpo do pedido não muda o plano', () => {
  const pedido = { auth: { token: { plano: 'gratis' } }, data: { plano: 'cinefilo', forcar: true } }
  assert.equal(planoDoPedido(pedido), 'gratis')
})
