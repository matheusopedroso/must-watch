/*
 * O nome do episódio quando o TMDB em português só tem "Episódio 4": para muitas séries a tradução
 * do nome nunca foi cadastrada e o TMDB preenche com o número. Aí vale o nome em inglês (o original,
 * na maioria das séries); sem ele também, o "Episódio N" de sempre.
 * Quem usa: services/tmdb/series.js (temporada, episódio, notas), services/tmdb/detalhes.js (o
 * próximo e o último episódio) e, pelo functions/gerado/dublagem.cjs, o calendário e os avisos no celular.
 * Testes em tests/nome-episodio.test.mjs.
 */

// "Episódio 4", "Episode 4", "Ep. 4", "Capítulo 4", "Episodio 4", "第4話"… e vazio
const GENERICO = /^(?:epis[oó]dio|episode|[ée]pisode|ep\.?|cap[ií]tulo|chapter|folge|aflevering|odcinek)\s*#?\s*\d+$|^第\s*\d+\s*[話话集回]$|^\d+$/i

export const nomeGenerico = (nome) => {
  const limpo = String(nome ?? '').trim()
  return !limpo || GENERICO.test(limpo)
}

/* o nome a mostrar: o traduzido, senão o em inglês, senão "Episódio N" (ou vazio, sem número) */
export function nomeDoEpisodio(traduzido, ingles, numero) {
  if (!nomeGenerico(traduzido)) return String(traduzido).trim()
  if (!nomeGenerico(ingles)) return String(ingles).trim()
  return numero ? `Episódio ${numero}` : ''
}

/* algum nome da lista precisa do inglês? (para só então fazer a consulta a mais) */
export const algumGenerico = (episodios = [], campo = 'name') => episodios.some((e) => nomeGenerico(e?.[campo]))
