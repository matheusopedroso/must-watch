import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MINIMO_COM_CENA, temCenasSuficientes } from '../src/utils/faixa.js'

const com = (n) => Array.from({ length: n }, (_, i) => ({ chave: `c${i}`, poster: '/p.jpg', fundo: '/f.jpg' }))
const sem = (n) => Array.from({ length: n }, (_, i) => ({ chave: `s${i}`, poster: '/p.jpg', fundo: null }))

test('faixa inteira com cena vira faixa de cena', () => {
  assert.equal(temCenasSuficientes(com(15)), true)
})

test('faixa sem nenhuma cena continua em pôster ("Com a voz de…")', () => {
  assert.equal(temCenasSuficientes(sem(12)), false)
})

test('faixa vazia não vira cena (nada a mostrar)', () => {
  assert.equal(temCenasSuficientes([]), false)
})

test('o corte é o mínimo combinado, nem um a menos', () => {
  // 12 itens: 8 com cena = 2/3 exato → passa; 7 = abaixo → não passa
  assert.equal(temCenasSuficientes([...com(8), ...sem(4)]), true)
  assert.equal(temCenasSuficientes([...com(7), ...sem(5)]), false)
  assert.equal(MINIMO_COM_CENA, 2 / 3)
})

test('um item torto no meio não derruba a faixa', () => {
  assert.equal(temCenasSuficientes([...com(14), ...sem(1)]), true)
  assert.equal(temCenasSuficientes([null, undefined, ...com(14)]), true)
})
