/* App Check: o que dizer quando o token não vem (utils/appCheck.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deveAvisarAppCheck, motivoDaFalhaAppCheck } from '@/utils/appCheck'

const erro = (code) => ({ code })

test('motivoDaFalhaAppCheck: depuração só no dev; bloqueio no resto; rede e desconhecidos não', () => {
  assert.equal(motivoDaFalhaAppCheck(erro('appCheck/fetch-status-error'), { dev: true }), 'depuracao')
  assert.equal(motivoDaFalhaAppCheck(erro('appCheck/throttled'), { dev: true }), 'depuracao')
  assert.equal(motivoDaFalhaAppCheck(erro('appCheck/fetch-status-error')), 'bloqueio')
  assert.equal(motivoDaFalhaAppCheck(erro('appCheck/recaptcha-error'), { dev: true }), 'bloqueio')
  assert.equal(motivoDaFalhaAppCheck(erro('appCheck/fetch-network-error')), null)
  assert.equal(motivoDaFalhaAppCheck(new Error('outra coisa')), null)
  assert.equal(motivoDaFalhaAppCheck(null), null)
})

test('deveAvisarAppCheck: no dev sempre; em produção só com o App Check obrigatório', () => {
  assert.equal(deveAvisarAppCheck('depuracao', { dev: true }), true)
  assert.equal(deveAvisarAppCheck('depuracao', { dev: false, obrigatorio: true }), false)
  assert.equal(deveAvisarAppCheck('bloqueio', { dev: false }), false)
  assert.equal(deveAvisarAppCheck('bloqueio', { dev: false, obrigatorio: true }), true)
  assert.equal(deveAvisarAppCheck('bloqueio', { dev: true }), true)
  assert.equal(deveAvisarAppCheck(null, { dev: true, obrigatorio: true }), false)
})
