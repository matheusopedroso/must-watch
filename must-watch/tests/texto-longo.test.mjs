import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encurtarTexto } from '../src/utils/textoLongo.js'

test('encurtarTexto: curto fica inteiro', () => {
  assert.deepEqual(encurtarTexto('  Um texto curto.  ', 100), { curto: 'Um texto curto.', cortado: false })
  assert.deepEqual(encurtarTexto(null, 100), { curto: '', cortado: false })
})

test('encurtarTexto: corta no fim da frase quando dá', () => {
  const texto = 'Primeira frase bem comprida aqui. Segunda frase que passa do limite com folga.'
  assert.deepEqual(encurtarTexto(texto, 50), { curto: 'Primeira frase bem comprida aqui.', cortado: true })
})

test('encurtarTexto: sem frase no meio, corta na palavra e põe reticências', () => {
  const texto = 'palavra '.repeat(20).trim()
  const { curto, cortado } = encurtarTexto(texto, 50)
  assert.equal(cortado, true)
  assert.ok(curto.endsWith('palavra…'))
  assert.ok(curto.length <= 51)
})
