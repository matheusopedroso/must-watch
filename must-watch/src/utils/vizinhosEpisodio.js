/*
 * O episódio anterior e o próximo, atravessando a temporada (o último da 1 → o primeiro da 2;
 * o primeiro da 2 → o último da 1). Os especiais (temporada 0) ficam de fora, e temporada sem
 * episódio cadastrado é pulada. Quem usa: components/serie/NavegacaoEpisodios.vue.
 *   temporadas: [{ season_number, episode_count }] (o resumo da série, services/tmdb/series.js)
 * → { anterior: { temporada, episodio } | null, proximo: … | null }. Testes em tests/vizinhos-episodio.test.mjs.
 */
export function vizinhosDoEpisodio({ temporada, episodio, temporadas = [] }) {
  const t = Number(temporada)
  const e = Number(episodio)
  const lista = (temporadas || [])
    .map((s) => ({ numero: Number(s.season_number), total: Number(s.episode_count) || 0 }))
    .filter((s) => s.numero > 0 && s.total > 0)
    .sort((a, b) => a.numero - b.numero)
  const atual = lista.find((s) => s.numero === t)
  if (!t || !e || !atual) return { anterior: null, proximo: null }
  const i = lista.indexOf(atual)
  const anterior = e > 1
    ? { temporada: t, episodio: e - 1 }
    : i > 0 ? { temporada: lista[i - 1].numero, episodio: lista[i - 1].total } : null
  const proximo = e < atual.total
    ? { temporada: t, episodio: e + 1 }
    : i < lista.length - 1 ? { temporada: lista[i + 1].numero, episodio: 1 } : null
  return { anterior, proximo }
}
