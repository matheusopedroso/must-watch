/*
 * O próximo episódio de cada série, na parte que dá para decidir SEM consultar nada.
 * Usado pelo "Continuar assistindo" e pelo "O que eu quero ver hoje?" (série em andamento
 * como resposta para "Pouco tempo"). A parte que consulta o TMDB está em
 * services/proximoEpisodio.js.
 *
 * Testes em tests/proximo-episodio.test.mjs.
 */

/*
 * Os episódios vistos agrupados por série: `serie:ID:sTeE` → Map(serie:ID → { serieChave, id,
 * episodios: [{ temporada, episodio, quando }] }). `valor` pode ser o momento (número) ou
 * `{ quando }`, conforme a época em que foi gravado.
 */
export function agruparEpisodios(episodiosVistos) {
  const grupos = new Map()
  for (const [chave, valor] of Object.entries(episodiosVistos || {})) {
    const match = /^serie:(\d+):s(\d+)e(\d+)$/.exec(chave)
    if (!match) continue
    const serieChave = `serie:${match[1]}`
    const registro = grupos.get(serieChave) || { serieChave, id: Number(match[1]), episodios: [] }
    registro.episodios.push({
      temporada: Number(match[2]),
      episodio: Number(match[3]),
      quando: typeof valor === 'number' ? valor : Number(valor?.quando || 0),
    })
    grupos.set(serieChave, registro)
  }
  return grupos
}

/* o episódio mais avançado (temporada, depois episódio) — não o visto por último */
export function maiorProgresso(episodios) {
  return (episodios || []).reduce((maior, atual) => {
    if (!maior) return atual
    if (atual.temporada > maior.temporada) return atual
    if (atual.temporada === maior.temporada && atual.episodio > maior.episodio) return atual
    return maior
  }, null)
}

/*
 * Depois do `ultimo`, qual vem: o seguinte da mesma temporada ou o 1º da próxima (especiais,
 * a temporada 0, ficam de fora). `null` = a pessoa está no fim do que existe.
 */
export function proximoCandidato(serie, ultimo) {
  if (!ultimo) return null
  const temporadas = (serie?.seasons || [])
    .filter((s) => Number(s.season_number) > 0 && Number(s.episode_count) > 0)
    .sort((a, b) => a.season_number - b.season_number)

  const temporadaAtual = temporadas.find((s) => s.season_number === ultimo.temporada)
  if (temporadaAtual && ultimo.episodio < temporadaAtual.episode_count) {
    return { temporada: ultimo.temporada, episodio: ultimo.episodio + 1 }
  }
  const proximaTemporada = temporadas.find((s) => s.season_number > ultimo.temporada)
  if (proximaTemporada) return { temporada: proximaTemporada.season_number, episodio: 1 }
  return null
}

/* o episódio já foi ao ar? Sem data, NÃO: data desconhecida no TMDB costuma ser episódio anunciado */
export function jaLancou(dataIso, hoje = new Date()) {
  if (!dataIso) return false
  const [a, m, d] = String(dataIso).split('-').map(Number)
  if (!a || !m || !d) return false
  const dia = new Date(hoje)
  dia.setHours(0, 0, 0, 0)
  return new Date(a, m - 1, d) <= dia
}
