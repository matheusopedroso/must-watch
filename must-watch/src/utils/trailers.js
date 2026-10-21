/* Trailers do título (services/tmdb/detalhes.js). Testes em tests/trailers-titulo.test.mjs. */
/*
 * Trailers do título, um por versão: dublado, legendado, em português (sem dizer
 * qual) e original. Só YouTube; prefere trailer oficial ao teaser, e o mais novo.
 * Os de Portugal (pt-PT, "dobrado") ficam de fora: para o público brasileiro soam como erro.
 */
const ROTULOS_TRAILER = { dublado: 'Dublado', legendado: 'Legendado', portugues: 'Português', original: 'Original' }

export function trailersDe(videos = []) {
  const versaoDe = (v) => {
    const nome = String(v.name || '')
    if (v.iso_639_1 === 'pt' && (v.iso_3166_1 === 'PT' || /dobrad|portugal|\bpt-pt\b/i.test(nome))) return null
    if (v.iso_639_1 === 'pt') {
      if (/dublad/i.test(nome)) return 'dublado'
      if (/legendad/i.test(nome)) return 'legendado'
      return 'portugues'
    }
    return v.iso_639_1 === 'en' || !v.iso_639_1 ? 'original' : null
  }
  const pontos = (v) => (v.type === 'Trailer' ? 2 : 0) + (v.official ? 1 : 0)
  const melhor = new Map()
  for (const v of videos || []) {
    if (v?.site !== 'YouTube' || !v.key || !['Trailer', 'Teaser'].includes(v.type)) continue
    const versao = versaoDe(v)
    if (!versao) continue
    const atual = melhor.get(versao)
    const maisNovo = String(v.published_at || '') > String(atual?.published_at || '')
    if (!atual || pontos(v) > pontos(atual) || (pontos(v) === pontos(atual) && maisNovo)) melhor.set(versao, v)
  }
  return Object.keys(ROTULOS_TRAILER)
    .filter((versao) => melhor.has(versao))
    .map((versao) => ({
      versao,
      rotulo: ROTULOS_TRAILER[versao],
      chave: melhor.get(versao).key,
      nome: melhor.get(versao).name || 'Trailer',
    }))
}

