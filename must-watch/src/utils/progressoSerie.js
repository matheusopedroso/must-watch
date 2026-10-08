/*
 * Progresso de uma série para o botão de visto (anel que enche conforme os episódios vistos).
 *   resumo: resumoSerie do TMDB ({ seasons: [{ season_number, episode_count }], ultimoEpisodio })
 *   vistos: quantos episódios a pessoa marcou
 * Conta só o que JÁ FOI AO AR (até o último episódio exibido), para quem está em dia ver o anel cheio.
 * Especiais (temporada 0) não contam. → { vistos, total, fracao (0–1) } ou null sem dados.
 */
export function episodiosNoAr(resumo) {
  const temporadas = (resumo?.seasons || []).filter((s) => Number(s.season_number) > 0)
  if (!temporadas.length) return 0
  const ultimo = resumo.ultimoEpisodio
  if (!ultimo?.temporada) return temporadas.reduce((n, s) => n + (Number(s.episode_count) || 0), 0)
  return temporadas
    .filter((s) => Number(s.season_number) < ultimo.temporada)
    .reduce((n, s) => n + (Number(s.episode_count) || 0), 0) + (Number(ultimo.episodio) || 0)
}

export function progressoSerie(resumo, vistos = 0) {
  const total = episodiosNoAr(resumo)
  if (!total) return null
  const v = Math.max(0, Number(vistos) || 0)
  return { vistos: v, total, fracao: Math.min(1, v / total) }
}
