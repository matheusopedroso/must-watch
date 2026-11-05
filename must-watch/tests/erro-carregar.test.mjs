import { test } from 'node:test'
import assert from 'node:assert/strict'
import { erroNaoExiste, estadoDoErro, textosDoErro, tipoDoErro } from '../src/utils/erroCarregar.js'

test('o tipo do erro: 404 é "não existe", o resto é falha', () => {
  assert.equal(tipoDoErro({ status: 404 }), 'nao-existe')
  assert.equal(tipoDoErro(erroNaoExiste()), 'nao-existe')
  assert.equal(tipoDoErro({ status: 500 }), 'falha')
  assert.equal(tipoDoErro(new TypeError('Failed to fetch')), 'falha')
  assert.equal(tipoDoErro(undefined), 'falha')
})

test('o que a tela mostra depende da conexão, menos o "não existe"', () => {
  assert.equal(estadoDoErro('falha', true), 'falha')
  assert.equal(estadoDoErro('falha', false), 'sem-rede')
  assert.equal(estadoDoErro(true, false), 'sem-rede') // composable antigo, com erro = true
  assert.equal(estadoDoErro('nao-existe', false), 'nao-existe')
})

test('os textos', () => {
  assert.equal(textosDoErro('falha', 'o episódio').titulo, 'Não deu para carregar o episódio')
  assert.equal(textosDoErro('nao-existe', 'a temporada').titulo, 'Não encontramos a temporada')
  assert.match(textosDoErro('sem-rede').texto, /carrega sozinha/)
})
