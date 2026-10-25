import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { gradeDeNotas } from '../src/utils/notasEpisodios.js'

const require = createRequire(import.meta.url)
const { lerTemporadaOmdb, respostaDe } = require('../functions/notasEpisodios.js')

test('OMDb: lê a temporada, sem nota vira null e vem em ordem', () => {
  const o = {
    Response: 'True',
    Episodes: [
      { Title: 'Squeeze', Released: '1993-09-24', Episode: '3', imdbRating: '8.4' },
      { Title: 'Pilot', Released: '1993-09-10', Episode: '1', imdbRating: '8.1' },
      { Title: 'Deep Throat', Released: 'N/A', Episode: '2', imdbRating: 'N/A' },
    ],
  }
  assert.deepEqual(lerTemporadaOmdb(o), [
    { e: 1, n: 8.1, d: '1993-09-10', t: 'Pilot' },
    { e: 2, n: null, d: null, t: 'Deep Throat' },
    { e: 3, n: 8.4, d: '1993-09-24', t: 'Squeeze' },
  ])
  assert.deepEqual(lerTemporadaOmdb({ Response: 'False', Error: 'Series or season not found!' }), [])
})

test('a resposta tem o formato do TMDB e a grade aceita a nota sem votos (o IMDb não manda)', () => {
  const resposta = respostaDe({ 1: [{ e: 1, n: 8.1, d: '1993-09-10', t: 'Pilot' }, { e: 2, n: null, d: null, t: '' }] }, [1, 2])
  assert.equal(resposta.length, 2)
  assert.deepEqual(resposta[1], { numero: 2, episodios: [] })
  const g = gradeDeNotas(resposta, '2025-01-01')
  assert.deepEqual(g.temporadas[0].episodios.map((e) => e.nota), [8.1, null])
  assert.equal(g.temporadas[0].media, 8.1)
})
