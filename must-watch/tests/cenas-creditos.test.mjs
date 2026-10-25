import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cenasDosCreditos, rotuloCreditos } from '@/utils/cenasCreditos'

test('cenas dos créditos: pelo id ou pelo nome da palavra-chave; filme e série', () => {
  assert.deepEqual(cenasDosCreditos({ keywords: [{ id: 179430, name: 'aftercreditsstinger' }] }), { durante: false, depois: true })
  assert.deepEqual(cenasDosCreditos({ results: [{ id: 1, name: 'DuringCreditsStinger' }] }), { durante: true, depois: false })
  assert.deepEqual(cenasDosCreditos({ keywords: [{ id: 179431 }, { id: 179430 }] }), { durante: true, depois: true })
  assert.equal(cenasDosCreditos({ keywords: [{ id: 9715, name: 'superhero' }] }), null)
  assert.equal(cenasDosCreditos(null), null)
})

test('rótulo: curto no selo, longo ao tocar', () => {
  assert.equal(rotuloCreditos({ durante: false, depois: true }).curto, 'Pós-créditos')
  assert.equal(rotuloCreditos({ durante: true, depois: false }).curto, 'Cena nos créditos')
  assert.match(rotuloCreditos({ durante: true, depois: true }).longo, /durante e depois/)
  assert.equal(rotuloCreditos(null), null)
})
