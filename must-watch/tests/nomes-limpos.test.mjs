/*
 * Nomes de pessoa limpos antes de virar dublador (21/12/2026): o admin ainda achava cadastro só com número,
 * vírgula sobrando, parêntese de episódio, caractere quebrado. A limpeza é no ponto único de quem resolve o nome
 * (utils/motorDeImportacao.js → dubladorNoTmdb), e o filtro "Suspeitos" diz o porquê.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { limparNomeDePessoa, motivoDoNomeSuspeito, nomeSuspeito } from '@/utils/nomeDePessoa'

test('limpar: pontuação nas pontas, parêntese, aspas, espaços e o "Ã©" quebrado', () => {
  assert.equal(limparNomeDePessoa(' Bianca Alencar, '), 'Bianca Alencar')
  assert.equal(limparNomeDePessoa('- Carol Ruis;'), 'Carol Ruis')
  assert.equal(limparNomeDePessoa('Alexandre Apolinário (ep. 1-2, 7-9)'), 'Alexandre Apolinário')
  assert.equal(limparNomeDePessoa('"Gaby  Milani"'), 'Gaby Milani')
  assert.equal(limparNomeDePessoa('*Válter Santos*'), 'Válter Santos')
  assert.equal(limparNomeDePessoa('JosÃ© MarÃ§al'), 'José Marçal')
  assert.equal(limparNomeDePessoa('Márcio Simões Jr.'), 'Márcio Simões Jr.')
  assert.equal(limparNomeDePessoa("Conan O'Brien"), "Conan O'Brien")
  // o papel colado no nome ("Nome - Papel", de listas de vozes adicionais): fica só o nome
  assert.equal(limparNomeDePessoa('Carloz Magno - Menino (ep. 47)'), 'Carloz Magno')
  assert.equal(limparNomeDePessoa('Jonatas Carmona - Maki; Outras Vozes'), 'Jonatas Carmona')
  assert.equal(limparNomeDePessoa('Mary-Kate Olsen'), 'Mary-Kate Olsen')
})

test('suspeito, com o motivo: número, parêntese, caractere quebrado, pontuação nas pontas', () => {
  const casos = {
    'Fulano 2': 'número no nome',
    '1.07': 'não é nome de pessoa',
    'Alexandre Apolinário (ep. 1-2, 7-9)': 'parêntese no nome',
    'Bianca Alencar,': 'pontuação nas pontas',
    ', Bianca Alencar': 'pontuação nas pontas',
    'JosÃ© MarÃ§al': 'caractere quebrado',
    'Ana\uFFFD Souza': 'caractere quebrado',
    'Bruno #Camargo': 'caractere estranho',
    'Sylvia Salustti - Jornalista da TV': 'papel junto do nome',
    '2015-presente': 'número no nome',
  }
  for (const [nome, motivo] of Object.entries(casos)) assert.equal(motivoDoNomeSuspeito(nome), motivo, nome)
  for (const nome of ['Bianca Alencar', "Conan O'Brien", 'Mary-Kate Olsen', 'Márcio Simões Jr.', '朝倉あき']) assert.equal(motivoDoNomeSuspeito(nome), null, nome)
  assert.equal(nomeSuspeito('Fulano 2'), true)
})
