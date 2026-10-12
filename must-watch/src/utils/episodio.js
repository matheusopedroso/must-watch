/*
 * A página do episódio (EpisodioView), na parte que é só REGRA: a chave do episódio, os
 * grupos e as abas do elenco, o título da avaliação, o "⋮ Mais" e a série no formato do
 * cadastro de dublagem. Quem carrega é composables/useEpisodio.js.
 * Testes em tests/episodio.test.mjs.
 */

export const ELENCO_POR_PAGINA = 12

/* "serie:1399:s1e3" — o mesmo formato dos episódios vistos (stores/historico.js) */
export const chaveDoEpisodio = (serieChave, temporada, numero) =>
  (serieChave && temporada && numero ? `${serieChave}:s${temporada}e${numero}` : null)

/* "47 min" (vazio sem duração) */
export const duracaoDoEpisodio = (minutos) => (minutos ? `${minutos} min` : '')

/* ─── elenco ───────────────────────────────────────────────────────────────── */

/* principais (ou o elenco todo, quando o TMDB não separa), convidados e extras */
export const gruposDoElenco = (ep) => ({
  principais: ep?.elencoPrincipal || ep?.elenco || [],
  convidados: ep?.convidados || [],
  extras: ep?.extras || [],
})

/* as abas do elenco: só as categorias que têm gente */
export const abasDoElenco = (grupos) => [
  { id: 'principais', rotulo: 'Atores principais', total: grupos.principais.length },
  { id: 'convidados', rotulo: 'Convidados', total: grupos.convidados.length },
  { id: 'extras', rotulo: 'Extras', total: grupos.extras.length },
].filter((g) => g.total > 0)

/* a aba que abre: principais; sem eles, convidados; sem ninguém, extras */
export const abaInicialDoElenco = (ep) => (ep?.elencoPrincipal?.length ? 'principais' : ep?.convidados?.length ? 'convidados' : 'extras')

/* ─── avaliação, "⋮ Mais", dublagem ───────────────────────────────────────── */

/* "Ruptura — T1E3 · Em Defesa de Macrodados" */
export function tituloDaAvaliacao({ serie, temporada, numero, nome }) {
  return `${serie || 'Série'} — T${temporada}E${numero}${nome ? ` · ${nome}` : ''}`
}

export const opcoesMaisDoEpisodio = (ep) => [
  ep?.imdb && { id: 'imdb', icone: 'externo', rotulo: 'Ver no IMDb', descricao: 'Notas, elenco completo e curiosidades do episódio' },
].filter(Boolean)

export const linkImdbDoEpisodio = (ep) => (ep?.imdb ? `https://www.imdb.com/title/${ep.imdb}/` : null)

/* a série no formato que o cadastro de dublagem espera (temporadas sem os especiais) */
export const serieParaDublagem = (midiaSerie, serie) => ({
  ...midiaSerie,
  poster: serie?.poster_path || null,
  ano: serie?.ano || null,
  temporadasDetalhes: (serie?.seasons || []).filter((t) => t.season_number > 0).map((t) => ({ numero: t.season_number })),
})
