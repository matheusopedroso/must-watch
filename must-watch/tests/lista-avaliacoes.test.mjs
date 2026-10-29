import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dataDaAvaliacao, estrelasDaNota, ordenarAvaliacoes, perguntaDaAvaliacao, textoLongo } from '@/utils/listaAvaliacoes'

const lista = [
  { id: 'a', atualizadoEm: 100, descricao: '' },
  { id: 'b', atualizadoEm: 300, descricao: 'Ótimo' },
  { id: 'c', atualizadoEm: 200, descricao: '  ' }, // só espaço: conta como sem texto
  { id: 'd', atualizadoEm: 50, descricao: '', isMine: true },
  { id: 'e', atualizadoEm: 250, descricao: 'Fraco' },
  { id: 'f', atualizadoEm: 400, descricao: 'O fim…', spoiler: true }, // spoiler: depois das abertas
]

test('ordem: relevantes (a sua, com texto, com spoiler, só nota) e recentes', () => {
  assert.deepEqual(ordenarAvaliacoes(lista).map((a) => a.id), ['d', 'b', 'e', 'f', 'c', 'a'])
  assert.deepEqual(ordenarAvaliacoes(lista, 'recentes').map((a) => a.id), ['f', 'b', 'e', 'c', 'a', 'd'])
  assert.equal(lista[0].id, 'a') // não mexe na lista original
})

test('nota de 0 a 10 em 5 estrelas, com meia', () => {
  assert.deepEqual(estrelasDaNota(7), ['cheia', 'cheia', 'cheia', 'meia', 'vazia'])
  assert.deepEqual(estrelasDaNota(10), ['cheia', 'cheia', 'cheia', 'cheia', 'cheia'])
  assert.deepEqual(estrelasDaNota(0), ['vazia', 'vazia', 'vazia', 'vazia', 'vazia'])
  assert.deepEqual(estrelasDaNota(1), ['meia', 'vazia', 'vazia', 'vazia', 'vazia'])
  assert.deepEqual(estrelasDaNota(null), estrelasDaNota(0))
})

test('data: relativa na primeira semana, depois o dia', () => {
  const agora = new Date(2026, 9, 29, 15).getTime()
  assert.equal(dataDaAvaliacao(new Date(2026, 9, 29, 1).getTime(), agora), 'hoje')
  assert.equal(dataDaAvaliacao(new Date(2026, 9, 28, 23).getTime(), agora), 'ontem')
  assert.equal(dataDaAvaliacao(new Date(2026, 9, 25).getTime(), agora), 'há 4 dias')
  assert.match(dataDaAvaliacao(new Date(2026, 6, 31).getTime(), agora), /^31 de jul/)
  assert.match(dataDaAvaliacao(new Date(2025, 6, 31).getTime(), agora), /2025/)
  assert.equal(dataDaAvaliacao(0, agora), '')
})

test('pergunta e texto longo', () => {
  assert.equal(perguntaDaAvaliacao('filme'), 'O que você achou do filme?')
  assert.equal(perguntaDaAvaliacao('série'), 'O que você achou da série?')
  assert.equal(perguntaDaAvaliacao('episódio'), 'O que você achou do episódio?')
  assert.equal(textoLongo('x'.repeat(320)), false)
  assert.equal(textoLongo('x'.repeat(321)), true)
})
