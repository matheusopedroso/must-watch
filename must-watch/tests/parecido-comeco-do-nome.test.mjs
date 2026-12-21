/* "Mauro Eduardo" × "Mauro Eduardo Lima": a prévia sugere a mesma pessoa (utils/dubladorParecido.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sugestaoDeMesmaPessoa } from '@/utils/dubladorParecido'

const lista = [{ id: 'mw-mauro-eduardo-lima', nome: 'Mauro Eduardo Lima', obras: 269 }, { id: '9', nome: 'Ana Paula', obras: 12 }]

test('um nome é o começo do outro (2+ palavras): sugere o de mais obras', () => {
  assert.equal(sugestaoDeMesmaPessoa('Mauro Eduardo', lista)?.nome, 'Mauro Eduardo Lima')
  assert.equal(sugestaoDeMesmaPessoa('Mauro Eduardo Lima Neto', lista)?.nome, 'Mauro Eduardo Lima')
})

test('uma palavra só ou começo diferente: não sugere', () => {
  assert.equal(sugestaoDeMesmaPessoa('Mauro', lista), null)
  assert.equal(sugestaoDeMesmaPessoa('Eduardo Lima Mauro', lista), null)
  assert.equal(sugestaoDeMesmaPessoa('Ana Paula Silva', lista)?.nome, 'Ana Paula') // a prévia pergunta; o admin decide
})
