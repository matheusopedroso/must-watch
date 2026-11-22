import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chaveDoNome, correcoesParaLista, filtrarCorrecoes, parecidosNoApp, registroDaCorrecao } from '@/utils/nomesDubladores'

const lista = [
  { id: 1, nome: 'Mauro Ramos', obras: 120 },
  { id: 2, nome: 'Mauro Rames', obras: 3 },
  { id: 3, nome: 'Márcio Simões', obras: 50 },
  { id: 4, nome: 'Márcia Simões', obras: 10 },
  { id: 5, nome: 'Patrícia "Patt" Souza', obras: 8 },
]

test('parecidosNoApp: quem a importação confundiria, com o escolhido automático primeiro', () => {
  const r = parecidosNoApp('Mauro Rams', lista)
  assert.deepEqual(r.map((x) => x.dublador.id), [1, 2])
  assert.equal(r[0].automatico, true)
  assert.equal(r[0].motivo, 'Uma letra de diferença')
  assert.equal(parecidosNoApp('Mauro Ramos', lista)[0].motivo, 'Nome igual')
  // a/o de gênero não é a mesma pessoa
  assert.deepEqual(parecidosNoApp('Márcio Simões', lista).map((x) => x.dublador.id), [3])
  assert.equal(parecidosNoApp('Patt Souza', lista)[0].motivo, 'Mesmo apelido')
  assert.deepEqual(parecidosNoApp('ab', lista), [])
  // desativado não aparece
  assert.deepEqual(parecidosNoApp('Mauro Rams', lista, (id) => id === 1).map((x) => x.dublador.id), [2])
})

test('correcoesParaLista: as do app e as fixas do código, sem repetir, em ordem do nome certo', () => {
  const linhas = correcoesParaLista(
    { 'mauro rams': { id: 1, nome: 'Mauro Ramos', de: 'Mauro Rams' }, 'mauro rames': { id: null, nome: 'Mauro Rames', de: 'Mauro Rames', separado: true }, vazio: {} },
    { 'Sylvia Salusti': 'Sylvia Salustti', 'Mauro Rams': 'Outro' },
  )
  assert.deepEqual(linhas.map((l) => [l.de, l.para, l.separado, l.fixa]), [
    ['Mauro Rames', 'Mauro Rames', true, false],
    ['Mauro Rams', 'Mauro Ramos', false, false],
    ['Sylvia Salusti', 'Sylvia Salustti', false, true],
  ])
  assert.equal(filtrarCorrecoes(linhas, 'salust').length, 1)
  assert.equal(filtrarCorrecoes(linhas, '').length, 3)
})

test('registroDaCorrecao: pessoa certa ou à parte; a chave é a da importação', () => {
  assert.deepEqual(registroDaCorrecao('  Mauro   Rams ', { id: 1, nome: 'Mauro Ramos' }), { id: 1, local: null, nome: 'Mauro Ramos', de: 'Mauro Rams', separado: false })
  assert.deepEqual(registroDaCorrecao('Mauro Rames', null), { id: null, local: null, nome: 'Mauro Rames', de: 'Mauro Rames', separado: true })
  assert.equal(registroDaCorrecao('', null), null)
  assert.equal(chaveDoNome('Mauro Ramés'), 'mauro rames')
})
