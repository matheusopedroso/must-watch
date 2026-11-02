/* Nota da dublagem (meia a 5 estrelas, opcional) junto da avaliação */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mediaComVirgula, mediaDaDublagem, notaDublagemValida, rotuloNotaDublagem } from '@/utils/notaDublagem'

test('de meia a 5, de meia em meia; o resto é "não vi dublado"', () => {
  assert.equal(notaDublagemValida(4), 4)
  assert.equal(notaDublagemValida('5'), 5)
  assert.equal(notaDublagemValida(3.5), 3.5)
  assert.equal(notaDublagemValida(0.5), 0.5)
  for (const v of [0, 6, 3.2, 5.5, null, undefined, '', 'boa']) assert.equal(notaDublagemValida(v), null, String(v))
  assert.equal(rotuloNotaDublagem(5), 'Excelente')
  assert.equal(rotuloNotaDublagem(3.5), 'Boa')
  assert.equal(rotuloNotaDublagem(null), '')
})

test('média de quem deu nota à dublagem, sem as ocultas', () => {
  const avaliacoes = [
    { nota: 8, notaDublagem: 5 }, { nota: 6, notaDublagem: 4 }, { nota: 9, notaDublagem: null },
    { nota: 7 }, { nota: 2, notaDublagem: 1, oculto: true }, { nota: 10, notaDublagem: 5 },
  ]
  assert.deepEqual(mediaDaDublagem(avaliacoes), { media: 4.7, total: 3 })
  assert.deepEqual(mediaDaDublagem([{ nota: 5 }]), { media: null, total: 0 })
  assert.equal(mediaComVirgula(4.7), '4,7')
  assert.equal(mediaComVirgula(null), '')
})
