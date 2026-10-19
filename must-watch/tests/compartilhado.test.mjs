/* "Compartilhar → Must Watch": o que outro app mandou vira título ou busca */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerCompartilhado, nomeNoLink, textoParaBusca } from '@/utils/compartilhado'

test('link do IMDb/TMDB em qualquer campo abre o título', () => {
  assert.deepEqual(lerCompartilhado({ link: 'https://www.imdb.com/title/tt0133093/' }), { codigo: { fonte: 'imdb', codigo: 'tt0133093' } })
  // Android: o link vem no texto
  assert.deepEqual(lerCompartilhado({ titulo: 'Matrix (1999) - IMDb', texto: 'Matrix (1999) - IMDb https://m.imdb.com/title/tt0133093/?ref_=x' }), { codigo: { fonte: 'imdb', codigo: 'tt0133093' } })
  assert.deepEqual(lerCompartilhado({ texto: 'olha esse https://www.themoviedb.org/tv/1399-game-of-thrones' }), { codigo: { fonte: 'tmdb', tipo: 'serie', id: 1399 } })
  assert.deepEqual(lerCompartilhado({ texto: 'tt0944947' }), { codigo: { fonte: 'imdb', codigo: 'tt0944947' } })
})

test('Letterboxd e JustWatch: o nome sai do endereço', () => {
  assert.equal(nomeNoLink('https://letterboxd.com/film/the-matrix/'), 'the matrix')
  assert.equal(nomeNoLink('https://letterboxd.com/fulano/film/dune-2021/'), 'dune')
  assert.equal(nomeNoLink('https://www.justwatch.com/br/filme/divertida-mente-2'), 'divertida mente 2')
  assert.deepEqual(lerCompartilhado({ texto: 'Check out The Matrix on Letterboxd https://letterboxd.com/film/the-matrix/' }), { busca: 'the matrix' })
})

test('o resto vira busca pelo texto (sem links, sem a assinatura do site); nada útil → null', () => {
  assert.equal(textoParaBusca('Matrix (1999) - IMDb'), 'Matrix (1999)')
  assert.equal(textoParaBusca('“Duna: Parte Dois”\nveja em https://exemplo.com'), 'Duna: Parte Dois') // só a 1ª linha, sem aspas
  assert.deepEqual(lerCompartilhado({ titulo: 'Divertida Mente 2', link: 'https://www.netflix.com/title/123' }), { busca: 'Divertida Mente 2' })
  assert.equal(lerCompartilhado({ link: 'https://www.netflix.com/title/123' }), null)
  assert.equal(lerCompartilhado({}), null)
})
