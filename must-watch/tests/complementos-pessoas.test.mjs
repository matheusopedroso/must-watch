import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_GUARDADOS,
  ordemDaLista,
  paraLista,
  paraMapa,
  usar,
} from '../src/utils/complementosPessoas.js'

test('ida e volta: o mapa sobrevive à viagem pelo aparelho', () => {
  const mapa = { 100: { foto: '/a.jpg' }, 200: null, 300: { nome: 'Ana' } }
  const lista = paraLista(mapa, ['100', '200', '300'])
  assert.deepEqual(paraMapa(lista), mapa)
  assert.deepEqual(ordemDaLista(lista), ['100', '200', '300'])
})

test('"sem complemento" é guardado — é a resposta mais comum', () => {
  const lista = paraLista({ 100: null }, ['100'])
  assert.deepEqual(lista, [['100', null]])
  assert.deepEqual(paraMapa(lista), { 100: null })
  assert.ok('100' in paraMapa(lista), 'a chave existe, então ninguém pergunta de novo')
})

test('o corte mantém os usados por último, não os ids maiores', () => {
  // o bug que isto evita: objeto JS reordena chave numérica, e guardar como objeto
  // faria o corte manter os ids maiores em vez dos recém-usados
  const mapa = { 9: { n: 'nove' }, 10: { n: 'dez' }, 11: { n: 'onze' } }
  const lista = paraLista(mapa, ['11', '10', '9'], 2)
  assert.deepEqual(lista.map(([id]) => id), ['10', '9'], 'os dois últimos da ordem')
})

test('o corte respeita o máximo', () => {
  const mapa = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i, { n: i }]))
  const ordem = Object.keys(mapa)
  assert.equal(paraLista(mapa, ordem, 10).length, 10)
  assert.equal(paraLista(mapa, ordem, 100).length, 50, 'menos que o máximo volta inteiro')
  assert.ok(MAX_GUARDADOS >= 100, 'o padrão precisa cobrir vários títulos')
})

test('id repetido na ordem entra uma vez só', () => {
  const lista = paraLista({ 1: { n: 'a' }, 2: { n: 'b' } }, ['1', '2', '1'])
  assert.deepEqual(lista.map(([id]) => id), ['2', '1'], 'o uso mais recente manda')
  assert.equal(lista.length, 2)
})

test('id na ordem que não está mais no mapa é ignorado', () => {
  const lista = paraLista({ 1: { n: 'a' } }, ['1', '2'])
  assert.deepEqual(lista.map(([id]) => id), ['1'])
})

test('usar: move para o fim sem duplicar', () => {
  const ordem = ['1', '2', '3']
  usar(ordem, '2')
  assert.deepEqual(ordem, ['1', '3', '2'])
  usar(ordem, 4)
  assert.deepEqual(ordem, ['1', '3', '2', '4'], 'aceita número e guarda como texto')
  usar(ordem, null)
  usar(ordem, '')
  assert.deepEqual(ordem, ['1', '3', '2', '4'], 'id vazio não entra')
})

test('cópia estragada no aparelho não derruba o store', () => {
  assert.deepEqual(paraMapa(null), {})
  assert.deepEqual(paraMapa('texto solto'), {})
  assert.deepEqual(paraMapa([{ nao: 'é par' }, ['sozinho'], [], ['1', { n: 'ok' }]]), { 1: { n: 'ok' } })
  assert.deepEqual(ordemDaLista(null), [])
  assert.deepEqual(ordemDaLista([['1', null], 'lixo', ['', null]]), ['1'])
})

test('mapa e ordem vazios não geram lixo', () => {
  assert.deepEqual(paraLista({}, []), [])
  assert.deepEqual(paraLista(), [])
  assert.deepEqual(paraMapa([]), {})
})

test('pessoa só do app (mw-…): o "sem complemento" não fica no aparelho — a foto copiada depois aparece', async () => {
  const { paraLista, paraMapa } = await import('@/utils/complementosPessoas')
  const lista = paraLista({ 'mw-izabel-lira': null, 123: null, 'mw-rodrigo': { foto: 'x' } }, ['mw-izabel-lira', '123', 'mw-rodrigo'])
  assert.deepEqual(lista, [['123', null], ['mw-rodrigo', { foto: 'x' }]])
  // um null antigo de pessoa local, já guardado, é descartado ao ler (ela é lida de novo)
  assert.deepEqual(paraMapa([['mw-izabel-lira', null], ['123', null]]), { 123: null })
})
