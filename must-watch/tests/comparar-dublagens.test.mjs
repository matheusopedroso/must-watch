/* Comparar dublagens: a voz de cada personagem em cada versão */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resumoDaComparacao, tabelaDeComparacao } from '@/utils/compararDublagens'
import { lerRedublagens, resumoDasVersoes } from '@/utils/redublagens'

const require = createRequire(import.meta.url)
const { montarRedublagens, nomeDoEstudio } = require('../functions/redublagens.js')

const versoes = [
  { id: 'v1', rotulo: 'Herbert Richers · 1980', estudio: 'Herbert Richers' },
  { id: 'v2', rotulo: 'Delart · 2011', estudio: 'Delart' },
]
const ator = (id, nome, personagem) => ({ id, nome, personagem })
const grupos = [
  // a mesma voz nas duas (aponta as duas versões)
  { ator: ator(1, 'Mark Hamill', 'Luke'), dubladores: [{ id: 10, nome: 'Fulano', versoes: ['v1', 'v2'] }] },
  // vozes diferentes (uma por versão)
  { ator: ator(2, 'Harrison Ford', 'Han Solo'), dubladores: [{ id: 20, nome: 'Beltrano', versoes: ['v1'] }, { id: 21, nome: 'Ciclano', versoes: ['v2'] }] },
  // só na 2ª (dublador antigo, sem `versoes`: cai na do estúdio dele)
  { ator: ator(3, 'Carrie Fisher', 'Leia'), dubladores: [{ id: 30, nome: 'Fulana', estudio: 'Delart' }] },
  // ninguém em versão nenhuma (estúdio que não está na ficha): fica de fora
  { ator: ator(4, 'Extra', 'Figurante'), dubladores: [{ id: 40, nome: 'Sem versão', estudio: 'Outro' }] },
]

test('cada personagem com as vozes por versão; "mudou" quando a voz troca ou falta', () => {
  const t = tabelaDeComparacao(grupos, versoes)
  assert.deepEqual(t.colunas.map((c) => c.rotulo), ['Herbert Richers · 1980', 'Delart · 2011'])
  assert.deepEqual(t.linhas.map((l) => [l.ator.personagem, l.celulas.map((c) => c.map((d) => d.nome)), l.mudou]), [
    ['Luke', [['Fulano'], ['Fulano']], false],
    ['Han Solo', [['Beltrano'], ['Ciclano']], true],
    ['Leia', [[], ['Fulana']], true],
  ])
  assert.equal(t.total, 3)
  assert.equal(t.mudaram, 2)
  assert.equal(resumoDaComparacao(t), '2 de 3 personagens com outra voz')
})

test('uma versão só não compara; todas iguais dizem que se repetem', () => {
  assert.deepEqual(tabelaDeComparacao(grupos, versoes.slice(0, 1)).linhas, [])
  assert.equal(resumoDaComparacao(tabelaDeComparacao(grupos.slice(0, 1), versoes)), 'A voz se repete em todas as dublagens')
  assert.equal(resumoDaComparacao({ total: 0, mudaram: 0 }), '')
})

test('índice de redublagens: só obras com 2+ versões e com dados de algum dublador', () => {
  const dublagens = [
    { id: 'filme:11', dados: { chave: 'filme:11', ficha: { versoes: [{ estudio: '[[Herbert Richers]] / (VHS)', ano: '1980' }, { estudio: 'Delart', ano: 'c. 2011' }] } } },
    { id: 'serie:5', dados: { chave: 'serie:5', ficha: { versoes: [{ estudio: 'A' }, { estudio: 'B' }, { estudio: 'C', ano: '2020' }] } } },
    { id: 'filme:12', dados: { chave: 'filme:12', ficha: { versoes: [{ estudio: 'Só uma' }] } } },
    { id: 'filme:13', dados: { chave: 'filme:13', ficha: { versoes: [{ estudio: 'X' }, { estudio: 'Y' }] } } }, // ninguém tem os dados
  ]
  const dubladores = [
    { dados: { obras: { a: { chave: 'filme:11', titulo: 'Star Wars', poster: '/sw.jpg', ano: 1977 }, b: { chave: 'serie:5', titulo: 'Série', ano: '2001' } } } },
    { dados: { obras: { c: { chave: 'filme:12', titulo: 'Única' } } } },
  ]
  const doc = montarRedublagens(dublagens, dubladores, 99)
  assert.equal(doc.total, 2)
  assert.equal(doc.atualizadoEm, 99)
  const lidos = lerRedublagens(doc)
  // mais dublagens primeiro
  assert.deepEqual(lidos.map((i) => i.chave), ['serie:5', 'filme:11'])
  assert.deepEqual(lidos[1], {
    chave: 'filme:11', tipo: 'filme', id: 11, titulo: 'Star Wars', poster: '/sw.jpg', ano: '1977',
    versoes: [{ estudio: 'Herbert Richers', ano: '1980' }, { estudio: 'Delart', ano: '2011' }],
  })
  assert.equal(resumoDasVersoes(lidos[0].versoes), 'A · B · C (2020)')
})

test('redublagens: documento inválido não quebra a página', () => {
  assert.deepEqual(lerRedublagens(null), [])
  assert.deepEqual(lerRedublagens({ versao: 2, itens: '[]' }), [])
  assert.deepEqual(lerRedublagens({ versao: 1, itens: '{quebrado' }), [])
  assert.equal(nomeDoEstudio('MGE Studios (1ª-5ª Temporada)'), 'MGE Studios')
  assert.equal(resumoDasVersoes([{ estudio: '', ano: '' }]), 'Estúdio não informado')
})

test('selo de redublagem: o número de dublagens pela chave do título (0 quando tem uma só)', async () => {
  const { dublagensDaObra } = await import('@/composables/useRedublagens')
  const mapa = new Map([['f11', 3], ['s5', 2]])
  assert.equal(dublagensDaObra(mapa, { tipo: 'filme', id: 11 }), 3)
  assert.equal(dublagensDaObra(mapa, { chave: 'serie:5' }), 2)
  assert.equal(dublagensDaObra(mapa, { tipo: 'filme', id: 12 }), 0)
  assert.equal(dublagensDaObra(null, { tipo: 'filme', id: 11 }), 0)
})

test('rótulo da dublagem nas sugestões: redublagem para todos, "Dublado" só com o foco', async () => {
  const { rotuloDaDublagem } = await import('@/composables/useRedublagens')
  assert.equal(rotuloDaDublagem(3, false), '3 dublagens')
  assert.equal(rotuloDaDublagem(2, true), '2 dublagens')
  assert.equal(rotuloDaDublagem(0, true), 'Dublado')
  assert.equal(rotuloDaDublagem(0, false), '')
})
