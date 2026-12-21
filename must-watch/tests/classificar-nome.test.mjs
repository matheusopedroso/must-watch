/* Quem é pessoa, papel ou lixo (utils/classificarNome.js), com os nomes reais do índice de 21/12/2026 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classeDoNome, MOTIVOS_FORA } from '@/utils/classificarNome'

const c = (nome, opcoes) => classeDoNome(nome, opcoes).classe

test('papel ou crédito técnico: o pedido ("Locução, Placas, Filho do Padeiro, Taxista, Morador 1")', () => {
  for (const nome of ['Locução', 'Locuções', 'Placas', 'Letreiros', 'Filho do Padeiro', 'Taxista', 'Morador 1', 'Morador #2',
    'Homem 2', 'Garçom (ep. 3)', 'Narrador', 'Policial 3', 'Mulher do Taxista', 'Vozes Adicionais', 'Coro', 'Insert']) {
    assert.equal(c(nome), 'papel', nome)
  }
})

test('igual a um personagem da própria obra → papel', () => {
  const personagens = new Set(['garota maravilha', 'agumon'])
  assert.equal(c('Garota Maravilha', { personagens }), 'papel')
  assert.equal(c('Agumon', { personagens }), 'papel')
  assert.equal(classeDoNome('Agumon', { personagens }).motivo, MOTIVOS_FORA.personagem)
})

test('lixo: títulos de episódio, palavras soltas, categoria', () => {
  for (const nome of ['O Gênio da Bola', 'A Namorada do Zezé', 'O Barato que Dá', 'Ausente', 'Confirmar', 'Categoria:Filmes de 2011', '2015-presente']) {
    assert.equal(c(nome), 'lixo', nome)
  }
})

test('pessoa: nomes reais que uma lista de palavras barraria', () => {
  for (const nome of ['André Filho', 'Lúcio Mauro Filho', 'Maria da Penha', 'Newton da Matta', 'Suzete Piloto', 'Nicole Príncipe',
    'Jarbas Homem de Mello', 'Rei Rodríguez', 'Desconhecido nº 10', 'Dubladora Desconhecida nº 4']) {
    assert.equal(c(nome), 'pessoa', nome)
  }
})

test('quem o TMDB ou o app já conhece é pessoa, mesmo de uma palavra ("Almirante", "Pelé")', () => {
  assert.equal(c('Almirante', { conhecida: true }), 'pessoa')
  assert.equal(c('Pelé', { conhecida: true }), 'pessoa')
  assert.equal(c('Almirante'), 'papel') // sem TMDB nem cadastro: a palavra de papel manda
})

test('uma palavra só, sem TMDB nem cadastro: dúvida (importa com selo "confira")', () => {
  for (const nome of ['Lacarv', 'Gottsha', 'Matosu']) assert.equal(c(nome), 'duvida', nome)
  assert.equal(c('Fiuk', { conhecida: true }), 'pessoa')
})

test('duas pessoas num nome: dividir', () => {
  const r = classeDoNome('Arthur Salerno/Hector Gomes')
  assert.equal(r.classe, 'dividir')
  assert.deepEqual(r.partes, ['Arthur Salerno', 'Hector Gomes'])
})

test('o "conhecida" não salva o que é lixo de leitura, mas vence as suspeitas leves', () => {
  assert.equal(c('Categoria:Filmes de 2011', { conhecida: true }), 'lixo')
  assert.equal(c('1ª-2ª', { conhecida: true }), 'lixo')
  assert.equal(c('MariMoon', { conhecida: true }), 'pessoa')
  assert.equal(c('MPB-4', { conhecida: true }), 'pessoa')
  for (const nome of ['Personagens', 'Inaudível', 'Jr.']) assert.equal(c(nome), 'lixo', nome)
})
