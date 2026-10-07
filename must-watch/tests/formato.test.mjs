/* normalizar(): filme e série do TMDB viram o mesmo objeto do app */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizar } from '@/services/tmdb/formato.js'

test('filme', () => {
  const m = normalizar({ media_type: 'movie', id: 603, title: 'Matrix', original_title: 'The Matrix', release_date: '1999-03-31', poster_path: '/p.jpg', vote_average: 8.234, genre_ids: [28] })
  assert.equal(m.chave, 'filme:603')
  assert.equal(m.tipo, 'filme')
  assert.equal(m.titulo, 'Matrix')
  assert.equal(m.tituloOriginal, 'The Matrix')
  assert.equal(m.ano, '1999')
  assert.equal(m.nota, 8.2)
  assert.deepEqual(m.generoIds, [28])
})

test('série (tipo forçado quando a resposta não traz media_type)', () => {
  const s = normalizar({ id: 1399, name: 'Game of Thrones', original_name: 'Game of Thrones', first_air_date: '2011-04-17', genres: [{ id: 18, name: 'Drama' }] }, 'serie')
  assert.equal(s.chave, 'serie:1399')
  assert.equal(s.tipo, 'serie')
  assert.equal(s.ano, '2011')
  assert.deepEqual(s.generos, ['Drama'])
  assert.deepEqual(s.generoIds, [18])
})

test('campos ausentes viram valores seguros', () => {
  const m = normalizar({ media_type: 'movie', id: 1, title: 'Sem dados' })
  assert.equal(m.ano, null)
  assert.equal(m.poster, null)
  assert.equal(m.nota, null)
  assert.equal(m.votos, 0)
  assert.equal(m.sinopse, '')
  assert.equal(m.adulto, false)
})
