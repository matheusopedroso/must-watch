/*
 * Busca: o texto é o código (ou o link) de um título em outro site? Aí a busca vai direto nele,
 * em vez de procurar pelo nome. Testes em tests/codigo-externo.test.mjs.
 *
 *   "tt0133093", "imdb.com/title/tt0133093/", "m.imdb.com/pt/title/tt0133093"  → { fonte: 'imdb', codigo }
 *   "themoviedb.org/movie/603-matrix", ".../tv/1399"                            → { fonte: 'tmdb', tipo, id }
 *   qualquer outra coisa                                                         → null
 */
export function codigoExterno(texto) {
  const t = String(texto || '').trim()
  if (!t || /\s/.test(t)) return null // código não tem espaço: "tt 1" é busca normal
  const imdb = t.match(/^(?:https?:\/\/)?(?:[a-z]+\.)?imdb\.com\/(?:[a-z]{2}\/)?title\/(tt\d{5,10})\b/i) || t.match(/^(tt\d{5,10})$/i)
  if (imdb) return { fonte: 'imdb', codigo: imdb[1].toLowerCase() }
  const tmdb = t.match(/^(?:https?:\/\/)?(?:www\.)?themoviedb\.org\/(movie|tv)\/(\d+)/i)
  if (tmdb) return { fonte: 'tmdb', tipo: tmdb[1].toLowerCase() === 'tv' ? 'serie' : 'filme', id: Number(tmdb[2]) }
  return null
}

/*
 * Resposta do /find do TMDB (código do IMDb) → o que abrir:
 *   { tipo: 'filme' | 'serie', id }                                      título
 *   { tipo: 'episodio', serieId, temporada, episodio }                   episódio (o código do IMDb era dele)
 *   null                                                                 nada
 */
export function alvoDoFind(resposta) {
  const filme = resposta?.movie_results?.[0]
  if (filme?.id) return { tipo: 'filme', id: filme.id, item: filme }
  const serie = resposta?.tv_results?.[0]
  if (serie?.id) return { tipo: 'serie', id: serie.id, item: serie }
  const ep = resposta?.tv_episode_results?.[0]
  if (ep?.show_id && ep.season_number != null && ep.episode_number) {
    return { tipo: 'episodio', serieId: ep.show_id, temporada: ep.season_number, episodio: ep.episode_number }
  }
  return null
}
