/*
 * Itens do Trakt que chegam SEM o código do TMDB. A importação (traktHistorico.js) ignora quem
 * não tem `ids.tmdb` — título antigo ou pouco visto às vezes vem só com o do IMDb (e série, com o
 * do TVDB). Antes de agrupar, este passo pergunta ao TMDB pelo outro código
 * (/find/{código}?external_source=imdb_id|tvdb_id) e completa `ids.tmdb` no próprio item: as
 * funções de agrupar continuam iguais, só passam a enxergar esses itens.
 *
 * Uma consulta por código diferente (cache durante a sincronização), no máximo LIMITE_CONSULTAS
 * por sincronização. Item que já tem o código do TMDB não gera consulta nenhuma.
 * Testes em tests/ids-externos.test.mjs.
 */
const TMDB_API = 'https://api.themoviedb.org/3'
const LIMITE_CONSULTAS = 150

/* os outros códigos de um filme/série do Trakt, na ordem de tentativa */
const outrosCodigos = (ids = {}, tipo) => [
  ['imdb_id', ids.imdb],
  ...(tipo === 'show' ? [['tvdb_id', ids.tvdb]] : []),
].filter(([, valor]) => valor)

/* resposta do /find → id do TMDB do tipo pedido (filme ou série), ou null */
const idDoFind = (resposta, tipo) => Number((tipo === 'movie' ? resposta?.movie_results : resposta?.tv_results)?.[0]?.id) || null

/*
 * buscarFind(valor, fonte) → resposta do /find. Devolve recuperar(lista), que completa os itens
 * de uma lista do Trakt (histórico, watched, playback: { movie } ou { show, episode }), e
 * resumo() → { recuperados, semCodigo, consultas } (recuperados e semCodigo contam títulos).
 */
function criarRecuperador(buscarFind, { limite = LIMITE_CONSULTAS } = {}) {
  const cache = new Map()      // "movie:imdb_id:tt…" → id | null
  const recuperados = new Set()
  const perdidos = new Set()
  let consultas = 0

  async function idPara(objeto, tipo) {
    for (const [fonte, valor] of outrosCodigos(objeto.ids, tipo)) {
      const chave = `${tipo}:${fonte}:${valor}`
      if (!cache.has(chave)) {
        if (consultas >= limite) return null
        consultas += 1
        cache.set(chave, await buscarFind(valor, fonte).then((r) => idDoFind(r, tipo)).catch(() => null))
      }
      if (cache.get(chave)) return { id: cache.get(chave), chave }
    }
    return null
  }

  async function recuperar(lista) {
    for (const entrada of lista || []) {
      for (const tipo of ['movie', 'show']) {
        const objeto = entrada?.[tipo]
        if (!objeto?.ids || Number(objeto.ids.tmdb) || !outrosCodigos(objeto.ids, tipo).length) continue
        const achado = await idPara(objeto, tipo)
        const nome = `${tipo}:${outrosCodigos(objeto.ids, tipo)[0][1]}`
        if (achado) {
          objeto.ids.tmdb = achado.id
          recuperados.add(nome)
          perdidos.delete(nome)
        } else if (!recuperados.has(nome)) perdidos.add(nome)
      }
    }
    return lista
  }

  const resumo = () => ({ recuperados: recuperados.size, semCodigo: perdidos.size, consultas })
  return { recuperar, resumo }
}

/* o /find de verdade (servidor; a chave é o segredo TMDB_KEY) */
function buscarFindNoTmdb(chaveTmdb) {
  return async (valor, fonte) => {
    const url = `${TMDB_API}/find/${encodeURIComponent(valor)}?api_key=${chaveTmdb}&external_source=${fonte}`
    const resposta = await fetch(url)
    if (!resposta.ok) throw new Error(`TMDB find ${resposta.status}`)
    return resposta.json()
  }
}

module.exports = { criarRecuperador, buscarFindNoTmdb, idDoFind, outrosCodigos, LIMITE_CONSULTAS }
