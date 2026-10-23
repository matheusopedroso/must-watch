import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atualizarAgora, atualizarSeEscondido, prepararVersaoNova, useVersaoNova } from '@/composables/useVersaoNova'

test('versão nova: espera; atualiza no toque ou quando o app vai para segundo plano', () => {
  const { pronta } = useVersaoNova()
  let aplicadas = 0
  assert.equal(pronta.value, false)
  prepararVersaoNova(() => { aplicadas++ })
  assert.equal(pronta.value, true)
  globalThis.document = { visibilityState: 'visible' }
  atualizarSeEscondido()
  assert.equal(aplicadas, 0) // na tela: só a faixa
  globalThis.document.visibilityState = 'hidden'
  atualizarSeEscondido()
  assert.equal(aplicadas, 1)
  assert.equal(pronta.value, false)
  prepararVersaoNova(() => { aplicadas++ })
  atualizarAgora()
  assert.equal(aplicadas, 2)
  delete globalThis.document
})
