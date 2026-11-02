import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dataDaAvaliacao, estrelasComVirgula, estrelasDe, estrelasEmNota, notaEmEstrelas, ordenarAvaliacoes, passoDeEstrela,
  perguntaDaAvaliacao, textoLongo, valorNaEstrela,
} from '@/utils/listaAvaliacoes'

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

test('estrelas: de meia em meia, guardadas de 0 a 10', () => {
  assert.deepEqual(estrelasDe(3.5), ['cheia', 'cheia', 'cheia', 'meia', 'vazia'])
  assert.deepEqual(estrelasDe(5), ['cheia', 'cheia', 'cheia', 'cheia', 'cheia'])
  assert.deepEqual(estrelasDe(0.5), ['meia', 'vazia', 'vazia', 'vazia', 'vazia'])
  assert.deepEqual(estrelasDe(null), ['vazia', 'vazia', 'vazia', 'vazia', 'vazia'])
  // a nota do banco (0 a 10) ↔ estrelas
  assert.equal(notaEmEstrelas(7), 3.5)
  assert.equal(notaEmEstrelas(0), 0)
  assert.equal(notaEmEstrelas(null), null)
  assert.equal(estrelasEmNota(3.5), 7)
  assert.equal(estrelasEmNota(5), 10)
  assert.equal(estrelasEmNota(0), null)
  assert.equal(estrelasComVirgula(4.5), '4,5')
  assert.equal(estrelasComVirgula(4), '4')
})

test('escolher estrelas: metade da estrela e setas', () => {
  assert.equal(valorNaEstrela(4, 0.2), 3.5)
  assert.equal(valorNaEstrela(4, 0.8), 4)
  assert.equal(valorNaEstrela(1, 0.1), 0.5)
  assert.equal(passoDeEstrela(3, 1), 3.5)
  assert.equal(passoDeEstrela(5, 1), 5)
  assert.equal(passoDeEstrela(0.5, -1), 0.5)
  assert.equal(passoDeEstrela(null, 1), 0.5)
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
