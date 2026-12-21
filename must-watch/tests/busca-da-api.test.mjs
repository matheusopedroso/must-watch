import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listaDeBusca, resultadoDaBusca, consultaValida } from '../src/utils/buscaDaApi.js'

const partes = [
  { versao: 2, partes: 2, dados: JSON.stringify({ 1996790: ['Mauro Ramos', 'f', 1837, ['Delart'], ['O Rei Leão']], 'mw-maura-lima': ['Maura Lima', null, 3, [], []] }) },
  { versao: 2, dados: JSON.stringify({ 77: ['Ramos Mauro', null, 40, [], []], 88: ['Élcio Romar', null, 500, [], [], 2019], 99: ['Rosa Maria Baroli', null, 60, [], []] }) },
]
const lista = listaDeBusca(partes)

test('a lista enxuta junta as partes, guarda o nome sem acento e vem por número de obras', () => {
  assert.deepEqual(lista.map((p) => p[0]), ['1996790', '88', '99', '77', 'mw-maura-lima'])
  assert.deepEqual(lista[1], ['88', 'Élcio Romar', 'elcio romar', 500, 1])
  assert.doesNotMatch(JSON.stringify(lista), /Delart|Rei Leão/) // estúdios e títulos (do TMDB) ficam de fora
})

test('formato do TMDB (search/person): page, results, total_results; ids separados', () => {
  const r = resultadoDaBusca(lista, 'mauro')
  assert.equal(r.page, 1)
  assert.equal(r.total_results, 2)
  assert.deepEqual(r.results[0], { id: '1996790', tmdb_id: 1996790, mw_id: null, name: 'Mauro Ramos', works_count: 1837, deceased: false })
})

test('ordem: nome igual > começa com > palavra começa com > contém; empate por obras', () => {
  assert.deepEqual(resultadoDaBusca(lista, 'ramos mauro').results.map((p) => p.name), ['Ramos Mauro', 'Mauro Ramos'])
  assert.deepEqual(resultadoDaBusca(lista, 'mau').results.map((p) => p.name), ['Mauro Ramos', 'Maura Lima', 'Ramos Mauro'])
  assert.deepEqual(resultadoDaBusca(lista, 'elcio').results.map((p) => [p.name, p.deceased]), [['Élcio Romar', true]])
  assert.deepEqual(resultadoDaBusca(lista, 'RÔMAR').results.map((p) => p.name), ['Élcio Romar'])
  assert.deepEqual(resultadoDaBusca(lista, 'aroli').results.map((p) => p.name), ['Rosa Maria Baroli'])
})

test('todas as palavras precisam aparecer; limite de 20', () => {
  assert.deepEqual(resultadoDaBusca(lista, 'mauro lima').results, [])
  const muitas = Array.from({ length: 30 }, (_, i) => [String(i), `Ana ${i}`, `ana ${i}`, i, 0])
  assert.equal(resultadoDaBusca(muitas, 'ana').results.length, 20)
  assert.equal(resultadoDaBusca(muitas, 'ana').total_results, 30)
})

test('consulta: 2 a 60 letras', () => {
  assert.equal(consultaValida('a'), false)
  assert.equal(consultaValida('  ab '), true)
  assert.equal(consultaValida('x'.repeat(61)), false)
  assert.equal(consultaValida(null), false)
})
