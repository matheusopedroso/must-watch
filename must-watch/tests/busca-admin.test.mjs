import { test } from 'node:test'
import assert from 'node:assert/strict'
import { juntarResultados, telasQueCombinam } from '../src/utils/buscaAdmin.js'

test('telasQueCombinam: pelo nome e pelo grupo, sem acento', () => {
  assert.deepEqual(telasQueCombinam('relat').map((t) => t.id), ['relatos'])
  assert.deepEqual(telasQueCombinam('sugestoes').map((t) => t.id), ['sugestoes'])
  assert.ok(telasQueCombinam('conteudo').length >= 4)
  assert.deepEqual(telasQueCombinam('  '), [])
})

test('juntarResultados: telas, dubladores, títulos e a busca nos testadores no fim', () => {
  const r = juntarResultados({
    texto: 'mat',
    telas: [],
    dubladores: [{ id: 'mw-1', nome: 'Mateus', estudios: ['Delart'], obras: 3 }],
    titulos: [{ chave: 'filme:603', tipo: 'filme', id: 603, titulo: 'Matrix', ano: '1999', poster: '/m.jpg' }],
  })
  assert.deepEqual(r.map((i) => i.grupo), ['Dubladores', 'Títulos', 'Testadores'])
  assert.deepEqual(r[0].para, { name: 'ator', params: { id: 'mw-1' } })
  assert.equal(r[0].detalhe, 'Delart · 3 títulos')
  assert.deepEqual(r[1].para, { name: 'detalhes', params: { tipo: 'filme', id: '603' } })
  assert.equal(r[1].detalhe, 'Filme · 1999')
  assert.deepEqual(r[2].para, { name: 'testadores', query: { busca: 'mat' } })
  assert.deepEqual(juntarResultados({ texto: ' ' }), [])
})
