/* Busca: código ou link de outro site vai direto no título */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alvoDoFind, codigoExterno } from '@/utils/codigoExterno'

test('reconhece código e links do IMDb e do TMDB; o resto é busca normal', () => {
  assert.deepEqual(codigoExterno('tt0133093'), { fonte: 'imdb', codigo: 'tt0133093' })
  assert.deepEqual(codigoExterno(' TT0133093 '), { fonte: 'imdb', codigo: 'tt0133093' })
  assert.deepEqual(codigoExterno('https://www.imdb.com/title/tt0133093/?ref_=nv_sr_srsg_0'), { fonte: 'imdb', codigo: 'tt0133093' })
  assert.deepEqual(codigoExterno('m.imdb.com/pt/title/tt0944947/'), { fonte: 'imdb', codigo: 'tt0944947' })
  assert.deepEqual(codigoExterno('https://www.themoviedb.org/movie/603-the-matrix'), { fonte: 'tmdb', tipo: 'filme', id: 603 })
  assert.deepEqual(codigoExterno('themoviedb.org/tv/1399?language=pt-BR'), { fonte: 'tmdb', tipo: 'serie', id: 1399 })
  for (const busca of ['Matrix', 'tt 0133', 'tt012', 'imdb', 'https://letterboxd.com/film/the-matrix/', 'Matrix tt0133093']) {
    assert.equal(codigoExterno(busca), null, busca)
  }
})

test('o /find vira o que abrir: filme, série ou o episódio (com a série)', () => {
  assert.deepEqual(alvoDoFind({ movie_results: [{ id: 603 }], tv_results: [] }), { tipo: 'filme', id: 603, item: { id: 603 } })
  assert.deepEqual(alvoDoFind({ movie_results: [], tv_results: [{ id: 1399 }] }), { tipo: 'serie', id: 1399, item: { id: 1399 } })
  assert.deepEqual(alvoDoFind({ tv_episode_results: [{ show_id: 1399, season_number: 3, episode_number: 9 }] }), { tipo: 'episodio', serieId: 1399, temporada: 3, episodio: 9 })
  assert.equal(alvoDoFind({ movie_results: [], tv_results: [] }), null)
  assert.equal(alvoDoFind(null), null)
})
