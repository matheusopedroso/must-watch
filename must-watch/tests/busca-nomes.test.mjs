import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buscarNomes, criarBuscaDeNomes } from '@/utils/buscaNomes'
import { dividirIndiceBusca, idParteBusca, lerIndiceBusca, montarIndiceBusca } from '@/utils/indiceBusca'

const LISTA = [
  { id: '1', nome: 'Wendel Bezerra', obras: 900 },
  { id: '2', nome: 'Márcio Simões', obras: 760 },
  { id: '3', nome: 'Guilherme Briggs', obras: 950 },
  { id: '4', nome: 'Wendel Silva', obras: 3 },
  { id: '5', nome: 'Mauro Ramos', obras: 1000 },
  { id: '5', nome: 'Repetido', obras: 1 }, // id repetido não derruba
]
const nomes = (r) => r.map((d) => d.nome)

test('buscarNomes: erro de digitação, começo do nome e sem acento', () => {
  const indice = criarBuscaDeNomes(LISTA)
  assert.deepEqual(nomes(buscarNomes(indice, 'Wendel Bezera')), ['Wendel Bezerra'])
  assert.deepEqual(nomes(buscarNomes(indice, 'wen bez')), ['Wendel Bezerra'])
  assert.deepEqual(nomes(buscarNomes(indice, 'marcio simoes')), ['Márcio Simões'])
  assert.deepEqual(nomes(buscarNomes(indice, 'Gulherme')), ['Guilherme Briggs'])
})

test('buscarNomes: todas as palavras precisam bater; no empate, quem tem mais títulos primeiro; menos de 2 letras não busca', () => {
  const indice = criarBuscaDeNomes(LISTA)
  assert.deepEqual(nomes(buscarNomes(indice, 'wendel')), ['Wendel Bezerra', 'Wendel Silva'])
  assert.deepEqual(buscarNomes(indice, 'wendel ramos'), [])
  assert.deepEqual(buscarNomes(indice, 'w'), [])
  assert.equal(buscarNomes(indice, 'mauro')[0].obras, 1000)
})

test('dividirIndiceBusca: uma parte enquanto cabe; divide ao passar do alvo e lê tudo de volta', () => {
  const lista = Array.from({ length: 300 }, (_, i) => ({ id: String(i + 1), nome: `Dublador Número ${i + 1}`, foto: '/abcdefghijklmnopqrstuvwxyz1.jpg', obras: i, estudios: ['Delart'], titulos: ['Um Título Qualquer'] }))
  const pessoas = montarIndiceBusca(lista)
  const inteiro = dividirIndiceBusca(pessoas, 1)
  assert.equal(inteiro.principal.partes, 1)
  assert.deepEqual(inteiro.extras, [])
  const dividido = dividirIndiceBusca(pessoas, 1, 10_000)
  assert.ok(dividido.principal.partes > 1)
  assert.equal(dividido.extras.length, dividido.principal.partes - 1)
  assert.ok(dividido.maiorParte <= 10_000)
  const lidos = [dividido.principal, ...dividido.extras].flatMap(lerIndiceBusca)
  assert.equal(lidos.length, 300)
  assert.deepEqual(lidos.find((d) => d.id === '300'), lerIndiceBusca(inteiro.principal).find((d) => d.id === '300'))
  assert.equal(idParteBusca(0), 'dubladoresBusca')
  assert.equal(idParteBusca(2), 'dubladoresBusca-2')
})
