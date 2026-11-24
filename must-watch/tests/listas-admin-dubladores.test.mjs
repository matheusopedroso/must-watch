import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dubladoresIncompletos, dubladoresParaDescricao, entraNaDescricao, obrasParaDescricao } from '../src/utils/listasAdminDubladores.js'
import { lerIndiceBusca, montarIndiceBusca } from '../src/utils/indiceBusca.js'

// o índice da Busca como o app lê (o mesmo caminho do aparelho)
const indice = lerIndiceBusca({
  versao: 2,
  dados: JSON.stringify(montarIndiceBusca([
    { id: '100', nome: 'Mauro Ramos', obras: 1700 },
    { id: 'mw-fulano', nome: 'Fulano Local', obras: 3 },
    { id: '200', nome: 'Completa da Silva', obras: 50 },
    { id: '300', nome: 'Sem Obras', obras: 0 },
  ])),
})
const completo = { foto: 'f', biografia: 'b', nascimento: '1950', localNascimento: 'SP', situacao: 'vivo', perfilDublagem: { a: 1 }, wikidata: 'Q1' }
const complementos = new Map([
  ['200', completo],
  ['mw-fulano', { nome: 'Fulano Corrigido', biografia: 'da wiki', origemBiografia: 'wiki' }],
  ['100', { situacao: 'falecido' }],
])

test('Completar: só quem tem campo faltando, quem tem mais obras primeiro, nome do complemento', () => {
  const lista = dubladoresIncompletos(indice, complementos)
  assert.deepEqual(lista.map((d) => d.id), ['100', 'mw-fulano', '300'])
  assert.equal(lista[1].nome, 'Fulano Corrigido')
  assert.equal(lista[0].obras, 1700)
  assert.ok(lista[0].faltando.includes('falecimento')) // falecido sem data
  assert.ok(lista[0].faltando.includes('wikidata'))
})

test('Biografias: só quem tem obras, com a biografia e a origem do complemento', () => {
  const lista = dubladoresParaDescricao(indice, complementos)
  assert.deepEqual(lista.map((d) => d.id), ['100', '200', 'mw-fulano'])
  const fulano = lista.find((d) => d.id === 'mw-fulano')
  assert.deepEqual(fulano, { id: 'mw-fulano', nome: 'Fulano Corrigido', local: true, biografia: 'da wiki', origemBiografia: 'wiki', obras: 3 })
})

test('Biografias: os filtros da tela (manual nunca entra)', () => {
  const base = { local: true }
  assert.equal(entraNaDescricao({ ...base, biografia: '' }), true)
  assert.equal(entraNaDescricao({ ...base, biografia: 'x', origemBiografia: 'wiki' }), true)
  assert.equal(entraNaDescricao({ ...base, biografia: 'x', origemBiografia: 'gerada' }), false)
  assert.equal(entraNaDescricao({ ...base, biografia: 'x', origemBiografia: 'gerada' }, { gerada: true }), true)
  assert.equal(entraNaDescricao({ ...base, biografia: 'x', origemBiografia: 'manual' }, { gerada: true, daWiki: true }), false)
  assert.equal(entraNaDescricao({ local: false, biografia: '' }), false) // quem tem TMDB só com o filtro
  assert.equal(entraNaDescricao({ local: false, biografia: '' }, { comTmdb: true }), true)
})

test('Biografias: as obras de um documento, sem as que não têm título', () => {
  const obras = obrasParaDescricao({
    obras: {
      'filme:1|9': { chave: 'filme:1', tipo: 'filme', titulo: 'Toy Story', ano: 1995, atorNome: 'Tom Hanks', personagem: 'Woody', estudio: 'Delart', extra: 'x' },
      'filme:2|9': { chave: 'filme:2' },
    },
  })
  assert.deepEqual(obras, [{ chave: 'filme:1', tipo: 'filme', titulo: 'Toy Story', ano: 1995, atorNome: 'Tom Hanks', personagem: 'Woody', estudio: 'Delart' }])
  assert.deepEqual(obrasParaDescricao({}), [])
})
