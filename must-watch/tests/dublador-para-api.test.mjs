import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { camposDoFirestore } from '../src/utils/dadosPublicos.js'
import { dubladorParaApi } from '../src/utils/dubladorParaApi.js'

// dubladores/mw-elza-martins real (não dividido: as 120 obras no próprio documento), como a borda serve
const rest = JSON.parse(readFileSync(new URL('./fixtures/dublador-elza-martins-rest.json', import.meta.url), 'utf8'))
const doc = camposDoFirestore(rest.fields)
const api = dubladorParaApi(doc, { id: 'mw-elza-martins', pagina: 1, totalPaginas: 1, obras: doc.obras })

test('cabeçalho: ids, nome nosso, situação e páginas', () => {
  assert.deepEqual(
    { id: api.id, tmdb_id: api.tmdb_id, mw_id: api.mw_id, name: api.name, page: api.page, total_pages: api.total_pages },
    { id: 'mw-elza-martins', tmdb_id: null, mw_id: 'mw-elza-martins', name: 'Elza Martins', page: 1, total_pages: 1 },
  )
  assert.equal(typeof api.deceased, 'boolean')
  assert.equal(dubladorParaApi({ nome: 'X' }, { id: '123', pagina: 1, totalPaginas: 1, obras: {} }).tmdb_id, 123)
})

test('trabalhos pelos ids (obra e ator original), sem nada do TMDB', () => {
  assert.equal(api.works.length, 120)
  const panaca = api.works.find((w) => w.id === 6471)
  assert.deepEqual(panaca, { media_type: 'movie', id: 6471, actor: { tmdb_id: 101231, mw_id: null }, studios: ['Herbert Richers', 'Herbert Richers, Rio de Janeiro'], seasons: [], note: null, dubbing_year: null, source: 'dublagem_wiki' })
  assert.deepEqual(api.works.find((w) => w.id === 1924).actor, { tmdb_id: null, mw_id: 'mw-tress-macneille' })
  const texto = JSON.stringify(api)
  assert.doesNotMatch(texto, /"titulo"|"title"|poster|atorNome|atorFoto|personagem|firebasestorage|"foto"|O Panaca|Lillian Adams/)
})

test('vozes adicionais só na página 1, também só com os ids', () => {
  assert.ok(api.additional_voices.length >= 1)
  assert.deepEqual(Object.keys(api.additional_voices[0]), ['media_type', 'id', 'studios'])
  const p2 = dubladorParaApi(doc, { id: 'mw-elza-martins', pagina: 2, totalPaginas: 2, obras: {} })
  assert.deepEqual(p2.additional_voices, [])
})

test('entrada de série, ano da dublagem e chave fora do padrão', () => {
  const r = dubladorParaApi({ nome: 'Y' }, {
    id: '5', pagina: 1, totalPaginas: 1,
    obras: { 'serie:1399|22970': { estudio: 'Delart', temporadas: [1, 2], observacao: 'ep. 4', anoDublagem: 2020, origem: 'dublanet' }, lixo: { titulo: 'x' } },
  })
  assert.deepEqual(r.works, [{ media_type: 'tv', id: 1399, actor: { tmdb_id: 22970, mw_id: null }, studios: ['Delart'], seasons: [1, 2], note: 'ep. 4', dubbing_year: 2020, source: 'dublanet' }])
})
