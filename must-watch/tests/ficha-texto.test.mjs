import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'

test('ficha colada: rótulo sozinho na linha (sem ":"), valor na linha de baixo; "?" sai do estúdio', () => {
  const r = interpretarTextoSimples([
    'ESTÚDIO', 'Centauro?', '', 'MÍDIA', 'VHS / DVD / Televisão (SBT) / Pluto TV', '', '', 'ELENCO DE DUBLAGEM', '',
    'Eric Thal (Sansão): Affonso Amajones', '', 'Elizabeth Hurley (Dalila): Cecilia Lemes',
  ].join('\n'))
  assert.deepEqual(r.estudios, ['Centauro'])
  assert.equal(r.ficha.midia, 'VHS / DVD / Televisão (SBT) / Pluto TV')
  assert.deepEqual(r.linhas.map((l) => l.original), ['Eric Thal', 'Elizabeth Hurley'])
})

test('ficha colada: "Direção de dublagem", "Estúdio de dublagem", "Tradutora" não viram ator', () => {
  const r = interpretarTextoSimples('Estúdio de dublagem: Delart\nDireção de dublagem: Marisa Leal\nTRADUTORA\nPaloma Nascimento\nEric Thal (Sansão): Affonso Amajones')
  assert.deepEqual(r.estudios, ['Delart'])
  assert.equal(r.ficha.direcao, 'Marisa Leal')
  assert.equal(r.ficha.traducao, 'Paloma Nascimento')
  assert.deepEqual(r.linhas.map((l) => l.original), ['Eric Thal'])
})

test('ficha: "Personagem (Ator)", "Ator – Personagem" e marcador de lista', () => {
  const r = interpretarTextoSimples([
    'ELENCO DE DUBLAGEM',
    '• Kittisak (Novo Ator): Rogério César',
    '- Tanawat Tantiwaleeawat – Uncle Phol: Marcelo Campos',
    '* Anamai: César Emílio',
    'Spider-Man: Fulano de Tal',
  ].join('\n'))
  assert.deepEqual(r.linhas.map((l) => [l.original, l.personagem, l.dubladores[0].nome]), [
    ['Kittisak', 'Novo Ator', 'Rogério César'],
    ['Tanawat Tantiwaleeawat', 'Uncle Phol', 'Marcelo Campos'],
    ['Anamai', null, 'César Emílio'],
    ['Spider-Man', null, 'Fulano de Tal'], // traço sem espaço é parte do nome
  ])
})

test('ficha colada: "Fonte: …" e outros créditos da ficha não viram ator; o ponto final sai do nome', () => {
  const r = interpretarTextoSimples([
    'Ettore: Pierre Bittencourt', 'Roberto: Yuri Chesman.',
    'Outras vozes:', 'Ângela Couto, Carol Valença, Yuri Chesman.', '',
    'Fonte: Créditos Amazon, Henrique Carlassara.', 'Agradecimentos: Fulano', 'Pesquisa: Beltrano', 'Obs.: revisado em 2025',
    'Kevin Owen Jr.: Mauro Ramos Jr.',
  ].join('\n'))
  assert.deepEqual(r.linhas.map((l) => l.original), ['Ettore', 'Roberto', 'Kevin Owen Jr.'])
  assert.equal(r.linhas[1].dubladores[0].nome, 'Yuri Chesman')
  assert.equal(r.linhas[2].dubladores[0].nome, 'Mauro Ramos Jr.')
})
