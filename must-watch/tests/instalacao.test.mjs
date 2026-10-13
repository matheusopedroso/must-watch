/* O banner de instalar (utils/instalacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DIAS_DISPENSADO, deveMostrarBanner } from '@/utils/instalacao'

const DIA = 24 * 60 * 60 * 1000
const agora = 1_800_000_000_000

test('instalado (ou sem como instalar): nunca', () => {
  assert.equal(deveMostrarBanner({ modo: null, celular: true, agora }), false)
})

test('no computador só com o botão do navegador; no celular, também com as instruções', () => {
  assert.equal(deveMostrarBanner({ modo: 'prompt', celular: false, agora }), true)
  assert.equal(deveMostrarBanner({ modo: 'menu', celular: false, agora }), false)
  assert.equal(deveMostrarBanner({ modo: 'menu', celular: true, agora }), true)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, agora }), true)
})

test('"Agora não" segura o banner por 30 dias', () => {
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, dispensadoEm: agora - 2 * DIA, agora }), false)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, dispensadoEm: agora - DIAS_DISPENSADO * DIA, agora }), true)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, dispensadoEm: 'lixo', agora }), true)
  assert.equal(deveMostrarBanner(), false)
})
