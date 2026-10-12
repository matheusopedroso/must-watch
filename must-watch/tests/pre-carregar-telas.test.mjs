import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TELAS_FREQUENTES, deveAdiantar } from '../src/router/preCarregarTelas.js'

test('adianta quando a conexão é boa ou desconhecida (iPhone não informa)', () => {
  assert.equal(deveAdiantar(undefined), true)
  assert.equal(deveAdiantar({ effectiveType: '4g' }), true)
  assert.equal(deveAdiantar({ effectiveType: '3g' }), true)
})

test('não adianta com economia de dados nem em 2G', () => {
  assert.equal(deveAdiantar({ effectiveType: '4g', saveData: true }), false)
  assert.equal(deveAdiantar({ effectiveType: '2g' }), false)
  assert.equal(deveAdiantar({ effectiveType: 'slow-2g' }), false)
})

test('as telas adiantadas são as mais abertas', () => {
  assert.deepEqual(TELAS_FREQUENTES, ['detalhes', 'episodio'])
})
