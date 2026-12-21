/*
 * "Consertar nomes" (21/12/2026): o plano para os dubladores com nome errado, com a ação de cada um, antes de gravar.
 *   apagar   — não é pessoa ("1ª-2ª", "Categoria:Filmes", "2015-presente"): sai das obras (o ator fica "sem dublador identificado")
 *   juntar   — o nome limpo é de alguém que já existe ("Leandro Vila," → Leandro Vila)
 *   renomear — o nome limpo ainda não existe ("Henrique Carlassara." → Henrique Carlassara)
 *   conferir — à mão (duas pessoas num nome, número de verdade, nome de uma palavra só)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { partesDoNome, planoDeConserto } from '@/utils/consertoDeNomes'
import { limparNomeDePessoa } from '@/utils/nomeDePessoa'

const BUSCA = [
  { id: 'mw-1-2', nome: '1ª-2ª', obras: 3 },
  { id: 'mw-categoria-filmes', nome: 'Categoria:Filmes', obras: 1 },
  { id: 'mw-2015-presente', nome: '2015-presente', obras: 2 },
  { id: 'mw-anos-80', nome: 'Anos 80', obras: 0 },
  { id: 'mw-leandro-vila', nome: 'Leandro Vila,', obras: 2 },
  { id: '777', nome: 'Leandro Vila', obras: 40 },
  { id: 'mw-dado-monteiro-1-voz', nome: 'Dado Monteiro (1ª voz', obras: 0 },
  { id: '888', nome: 'Dado Monteiro', obras: 90 },
  { id: 'mw-henrique-carlassara', nome: 'Henrique Carlassara.', obras: 0 },
  { id: 'mw-jaime-queiroz', nome: 'Jaime Queiroz?', obras: 7 },
  { id: 'mw-sylvia', nome: 'Sylvia Salustti - Jornalista da TV', obras: 0 },
  { id: '999', nome: 'Sylvia Salustti', obras: 300 },
  { id: 'mw-arthur-hector', nome: 'Arthur Salerno/Hector Gomes', obras: 1 },
  { id: 'mw-mpb-4', nome: 'MPB-4', obras: 1 },
  { id: 'mw-gay', nome: 'Gay!!', obras: 1 },
  { id: '1', nome: 'Bianca Alencar', obras: 10 },
  { id: '4242', nome: 'Hector Gomes', obras: 12 },
  { id: 'mw-ronaldo-ou', nome: 'Ronaldo Rangel ou João Carlos Barroso', obras: 1 },
]

test('a ação de cada nome errado (e os certos ficam de fora)', () => {
  const plano = Object.fromEntries(planoDeConserto(BUSCA).map((p) => [p.nome, p]))
  assert.equal(plano['Bianca Alencar'], undefined)
  assert.equal(plano['1ª-2ª'].acao, 'apagar')
  assert.equal(plano['Categoria:Filmes'].acao, 'apagar')
  assert.equal(plano['2015-presente'].acao, 'apagar')
  assert.equal(plano['Anos 80'].acao, 'apagar')
  assert.deepEqual([plano['Leandro Vila,'].acao, plano['Leandro Vila,'].destino], ['juntar', { id: 777, local: null, nome: 'Leandro Vila' }])
  assert.deepEqual([plano['Dado Monteiro (1ª voz'].acao, plano['Dado Monteiro (1ª voz'].destino.nome], ['juntar', 'Dado Monteiro'])
  assert.deepEqual([plano['Sylvia Salustti - Jornalista da TV'].acao, plano['Sylvia Salustti - Jornalista da TV'].destino.id], ['juntar', 999])
  assert.deepEqual([plano['Henrique Carlassara.'].acao, plano['Henrique Carlassara.'].destino], ['renomear', { id: null, local: 'mw-henrique-carlassara', nome: 'Henrique Carlassara' }])
  assert.equal(plano['Jaime Queiroz?'].acao, 'renomear')
  for (const nome of ['MPB-4', 'Gay!!']) assert.equal(plano[nome].acao, 'conferir', nome)
  // duas pessoas num nome: dividir — as obras ficam com as duas (cada uma já existente ou nova, só do app)
  assert.equal(plano['Arthur Salerno/Hector Gomes'].acao, 'dividir')
  assert.deepEqual(plano['Arthur Salerno/Hector Gomes'].destinos, [
    { id: null, local: 'mw-arthur-salerno', nome: 'Arthur Salerno' },
    { id: 4242, local: null, nome: 'Hector Gomes' },
  ])
})

test('a ordem: apagar, juntar, renomear, conferir; dentro, mais títulos primeiro', () => {
  const acoes = planoDeConserto(BUSCA).map((p) => p.acao)
  assert.deepEqual([...new Set(acoes)], ['apagar', 'juntar', 'renomear', 'dividir', 'conferir'])
})

test('limpar também corta o parêntese aberto e o "?"/"." do fim (fica o "Jr.")', () => {
  assert.equal(limparNomeDePessoa('Dado Monteiro (1ª voz'), 'Dado Monteiro')
  assert.equal(limparNomeDePessoa('Jaime Queiroz?'), 'Jaime Queiroz')
  assert.equal(limparNomeDePessoa('Henrique Carlassara.'), 'Henrique Carlassara')
  assert.equal(limparNomeDePessoa('Paulo Mathias Jr.'), 'Paulo Mathias Jr.')
})

test('as partes de um nome com duas pessoas ("ou" é dúvida: não divide)', () => {
  assert.deepEqual(partesDoNome('Arthur Salerno/Hector Gomes'), ['Arthur Salerno', 'Hector Gomes'])
  assert.deepEqual(partesDoNome('Vinicius Barros /Marco Moreira'), ['Vinicius Barros', 'Marco Moreira'])
  assert.deepEqual(partesDoNome('Natali Pazete e Marcela Duarte'), ['Natali Pazete', 'Marcela Duarte'])
  assert.deepEqual(partesDoNome('Adna CruzVanessa Alves'), ['Adna Cruz', 'Vanessa Alves'])
  assert.deepEqual(partesDoNome('Márcia ReginaSandra Mara Azevedo'), ['Márcia Regina', 'Sandra Mara Azevedo'])
  assert.deepEqual(partesDoNome('Cláudio Corrêa e Castro'), []) // um nome só, com "e"
  assert.deepEqual(partesDoNome('Ronaldo Rangel ou João Carlos Barroso'), [])
  assert.deepEqual(partesDoNome('Grey DeLisle'), [])
  assert.deepEqual(partesDoNome('Bianca Alencar'), [])
})

test('cadastro só do app: papel sai sempre, título com 0–1 obra; com TMDB, fica', () => {
  const plano = planoDeConserto([
    { id: 'mw-taxista', nome: 'Taxista', obras: 1 },
    { id: 'mw-o-genio-da-bola', nome: 'O Gênio da Bola', obras: 1 },
    { id: 'mw-morador-1', nome: 'Morador 1', obras: 0 },
    { id: 'mw-locucao', nome: 'Locução', obras: 3 },
    { id: '555', nome: 'Almirante', obras: 1 },
    { id: 'mw-ana-paula', nome: 'Ana Paula', obras: 1 },
  ])
  const porId = Object.fromEntries(plano.map((i) => [i.id, i]))
  assert.equal(porId['mw-taxista'].acao, 'apagar')
  assert.match(porId['mw-taxista'].motivo, /papel/)
  assert.equal(porId['mw-o-genio-da-bola'].acao, 'apagar')
  assert.match(porId['mw-o-genio-da-bola'].motivo, /título/)
  assert.ok(porId['mw-morador-1'], 'Morador 1 entra (o número no nome já era suspeito)')
  assert.equal(porId['mw-locucao'].acao, 'apagar', 'o nome inteiro é crédito técnico: sai com qualquer número de obras')
  assert.equal(porId['555'], undefined)
  assert.equal(porId['mw-ana-paula'], undefined)
})
