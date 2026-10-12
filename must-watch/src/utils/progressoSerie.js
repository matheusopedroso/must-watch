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

/* ─── por temporada (página do título) ─────────────────────────────────────── */

/*
 * Quantos episódios a pessoa viu em cada temporada: Map(numero → vistos), a partir das chaves
 * `serie:ID:sTeE` de `episodiosVistos`.
 */
export function vistosPorTemporada(episodiosVistos, serieChave) {
  const mapa = new Map()
  const prefixo = `${serieChave}:s`
  for (const k of Object.keys(episodiosVistos || {})) {
    if (!k.startsWith(prefixo)) continue
    const m = k.slice(prefixo.length).match(/^(\d+)e(\d+)$/)
    if (m) mapa.set(Number(m[1]), (mapa.get(Number(m[1])) || 0) + 1)
  }
  return mapa
}

/*
 * Quantos episódios da temporada JÁ foram ao ar: tudo, se não há próximo episódio anunciado;
 * nada, se a temporada é posterior ao próximo; até o anterior ao próximo, se é a mesma.
 */
export function lancadosNaTemporada(temporada, proximoEpisodio) {
  if (!proximoEpisodio?.data) return temporada.episodios
  if (temporada.numero > proximoEpisodio.temporada) return 0
  if (temporada.numero === proximoEpisodio.temporada) {
    return Math.max(0, Math.min(temporada.episodios, proximoEpisodio.episodio - 1))
  }
  return temporada.episodios
}

/* Map(numero → { lancados, vistos, completa }): só contam episódios que já foram lançados */
export function progressoPorTemporada(temporadas, vistos, proximoEpisodio) {
  return new Map((temporadas || []).map((t) => {
    const lancados = lancadosNaTemporada(t, proximoEpisodio)
    const v = Math.min(vistos.get(t.numero) || 0, lancados)
    return [t.numero, { lancados, vistos: v, completa: lancados > 0 && v >= lancados }]
  }))
}

/* a série inteira: { lancados, vistos, pct } */
export function somarProgresso(porTemporada) {
  let lancados = 0
  let vistos = 0
  for (const p of porTemporada.values()) {
    lancados += p.lancados
    vistos += p.vistos
  }
  return { lancados, vistos, pct: lancados ? Math.round((vistos / lancados) * 100) : 0 }
}
