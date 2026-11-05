import { test } from 'node:test'
import assert from 'node:assert/strict'
import { limparFala, mensagemDoErroDeVoz } from '../src/utils/fala.js'

test('a fala vira busca: sem ponto final e sem espaços sobrando', () => {
  assert.equal(limparFala('Goku.'), 'Goku')
  assert.equal(limparFala('  quem dubla o   Goku?  '), 'quem dubla o Goku')
  assert.equal(limparFala('Vingadores: Ultimato'), 'Vingadores: Ultimato')
  assert.equal(limparFala(undefined), '')
})

test('erros do reconhecimento: mensagem clara, e nada quando a própria tela parou', () => {
  assert.match(mensagemDoErroDeVoz('not-allowed'), /Libere o microfone/)
  assert.match(mensagemDoErroDeVoz('no-speech'), /Não ouvi nada/)
  assert.equal(mensagemDoErroDeVoz('aborted'), '')
  assert.match(mensagemDoErroDeVoz('qualquer'), /falhou/)
})
