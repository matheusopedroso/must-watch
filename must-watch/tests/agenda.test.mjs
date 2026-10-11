import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENDA_PADRAO, DIAS, diasRepetidos, ehPadrao, nomeDoDia, quantosTrocados } from '../src/utils/agenda.js'

const copia = () => AGENDA_PADRAO.map((d) => ({ ...d }))

test('a semana tem sete dias, na ordem do Date.getDay()', () => {
  assert.equal(DIAS.length, 7)
  assert.equal(DIAS[0].sigla, 'dom', 'domingo é o índice 0, como no JavaScript')
  assert.equal(AGENDA_PADRAO.length, 7)
  assert.deepEqual(AGENDA_PADRAO.map((d) => d.dia), DIAS.map((d) => d.sigla))
})

test('padrão: nada trocado', () => {
  assert.equal(quantosTrocados(copia()), 0)
  assert.equal(ehPadrao(copia()), true)
})

test('trocar um dia conta um', () => {
  const a = copia()
  a[4] = { ...a[4], genero: 35, nome: 'Comédia' } // quinta deixa de ser Terror
  assert.equal(quantosTrocados(a), 1)
  assert.equal(ehPadrao(a), false)
})

test('trocar tudo conta sete', () => {
  const a = copia().map((d) => ({ ...d, genero: 99, nome: 'Documentário' }))
  assert.equal(quantosTrocados(a), 7)
})

test('agenda quebrada ou faltando não explode', () => {
  assert.equal(quantosTrocados(null), 0)
  assert.equal(quantosTrocados([]), 7, 'vazia é diferente do padrão em todos os dias')
  assert.equal(quantosTrocados([{ genero: 18 }]), 6, 'só o domingo bate')
  assert.equal(ehPadrao(undefined), true, 'sem agenda, vale o padrão')
})

test('gênero repetido é permitido — a função só aponta onde está', () => {
  assert.deepEqual(diasRepetidos(copia()), [], 'o padrão não repete nenhum')
  const a = copia()
  a[0] = { ...a[0], genero: 27, nome: 'Terror' } // domingo também vira Terror (já é o da quinta)
  assert.deepEqual(diasRepetidos(a), [27])
  assert.deepEqual(diasRepetidos(null), [])
})

test('nome do dia por extenso (para o leitor de tela)', () => {
  assert.equal(nomeDoDia('qui'), 'quinta-feira')
  assert.equal(nomeDoDia('sáb'), 'sábado')
  assert.equal(nomeDoDia('xxx'), 'xxx', 'sigla desconhecida volta como veio')
})
