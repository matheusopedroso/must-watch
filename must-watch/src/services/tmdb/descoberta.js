/*
 Descoberta: discover, novidades do dia, onde assistir, populares e em alta.
*/
import { TIPOS } from '@/utils/midia'
import { tmdb } from './cliente.js'
import { provedoresDaRegiao } from './detalhes.js'
import { paisAtual } from '@/utils/regiao'
import { comPosterPrimeiro, normalizar } from './formato.js'
import { MONETIZACAO_STREAMING } from '@/utils/provedores'

/*
  Discover (usado pela Sessão do dia).
  Atenção: filmes e séries usam nomes de filtro diferentes no TMDB,
  ex.: primary_release_date.gte (filme) × first_air_date.gte (série).
*/

export async function descobrir(tipo, params = {}) {
  const d = await tmdb(`discover/${TIPOS[tipo]}`, { include_adult: false, ...params })
  return {
    midias: (d.results || []).map((x) => normalizar(x, tipo)),
    totalPaginas: d.total_pages || 1,
  }
}

/*
 * Novidades de um dia (página Descobrir). O TMDB não registra quando um título
 * entra num catálogo; usamos o que ele tem e que fica próximo disso:
 *   filmes: lançamento DIGITAL no Brasil naquele dia
 *   séries: episódio exibido naquele dia, de série disponível em streaming no Brasil
 * `data` no formato AAAA-MM-DD. Até duas consultas por dia (ficam no cache do TMDB).
 * `provedores`: ids dos streamings escolhidos ("Meus streamings"); vazio = todos.
 * `onde`:
 *   'tudo' filmes digitais no Brasil + séries
 *   'vod'  filmes com lançamento digital em QUALQUER país naquele dia (sem região);
 *          quem decide se entra é estar em alguma loja (ver lojasDoFilme)
 */
const GENEROS_FORA_DA_DESCOBERTA = '10763,10766,10767' // jornalismo, novela, talk show (episódio todo dia)

export async function novidadesDoDia(data, provedores = [], onde = 'tudo') {
  const vod = onde === 'vod'
  const filtroStreaming = provedores.length && !vod
    ? { watch_region: paisAtual(), with_watch_providers: provedores.join('|'), with_watch_monetization_types: MONETIZACAO_STREAMING }
    : {}

  const [filmes, series] = await Promise.all([
    tmdb('discover/movie', {
      include_adult: false,
      ...(vod ? {} : { region: paisAtual() }), // VOD: data digital de qualquer país
      with_release_type: '4', // digital
      'release_date.gte': data,
      'release_date.lte': data,
      sort_by: 'popularity.desc',
      ...filtroStreaming,
    }).catch(() => ({})),
    vod ? Promise.resolve({}) : tmdb('discover/tv', {
      include_adult: false,
      'air_date.gte': data,
      'air_date.lte': data,
      watch_region: paisAtual(),
      with_watch_monetization_types: MONETIZACAO_STREAMING,
      without_genres: GENEROS_FORA_DA_DESCOBERTA,
      sort_by: 'popularity.desc',
      ...filtroStreaming,
    }).catch(() => ({})),
  ])
  // só com pôster (sem pôster quase sempre é cadastro incompleto); VOD com margem,
  // porque alguns saem por não estarem em loja nenhuma
  const montar = (lista, tipo, rotulo) => (lista || [])
    .filter((x) => x.poster_path)
    .slice(0, vod ? 20 : 12)
    .map((x) => ({ ...normalizar(x, tipo), novidade: rotulo(x) }))
  return {
    filmes: montar(filmes.results, 'filme', () => (vod ? 'VOD' : 'No digital')),
    // estreia no próprio dia = série nova; senão, episódio novo de série que já existia
    series: montar(series.results, 'serie', (x) => (x.first_air_date === data ? 'Estreia' : 'Episódio novo')),
  }
}

/*
 * Descobrir → Cinema: filmes com estreia nos cinemas do Brasil (tipos 2 e 3 do TMDB: limitada e
 * ampla) entre duas datas (AAAA-MM-DD), os mais populares primeiro. O filtro de data vale para a
 * data de estreia NA REGIÃO. Uma consulta, em cache; só com pôster. As datas: utils/cinema.js.
 */
export async function estreiasNosCinemas(inicio, fim, { selo = '', max = 20 } = {}) {
  const d = await tmdb('discover/movie', {
    include_adult: false,
    region: paisAtual(),
    with_release_type: '2|3',
    'release_date.gte': inicio,
    'release_date.lte': fim,
    sort_by: 'popularity.desc',
  })
  return (d.results || []).filter((x) => x.poster_path).slice(0, max).map((x) => ({ ...normalizar(x, 'filme'), novidade: selo }))
}

/*
 * Lojas (aluguel/compra) de um filme em qualquer país: Brasil primeiro, depois EUA,
 * depois o país com mais lojas. Uma consulta, em cache.
 *   { regiao: 'BR', aluguel: [...], compra: [...] } ou null (não está em loja)
 */
const mapaLoja = (lista) => (lista || []).map((p) => ({ id: p.provider_id, nome: p.provider_name, logo: p.logo_path }))
export async function lojasDoFilme(id) {
  try {
    const regioes = (await tmdb(`movie/${id}/watch/providers`, {}, null))?.results || {}
    const total = (r) => (regioes[r]?.rent?.length || 0) + (regioes[r]?.buy?.length || 0)
    const regiao = [paisAtual(), 'US', ...Object.keys(regioes).sort((a, b) => total(b) - total(a))].find((r) => total(r) > 0)
    if (!regiao) return null
    return { regiao, aluguel: mapaLoja(regioes[regiao].rent), compra: mapaLoja(regioes[regiao].buy) }
  } catch {
    return null
  }
}

/* Onde assistir um título no Brasil (cartões da Descobrir; carrega quando o cartão aparece) */
/*
 * Duração e onde assistir numa consulta só (detalhes básicos + watch/providers anexado).
 * É o que o "O que eu quero ver hoje?" precisa para conferir um título salvo pela pessoa —
 * o item do Quero ver não guarda duração. Em série, é a mesma consulta (e o mesmo cache) do
 * novidadeDaSerie. `provedores: null` = o título não está em lugar nenhum na região.
 */
export async function duracaoEOnde(tipo, id) {
  const d = await tmdb(`${TIPOS[tipo]}/${id}`, { append_to_response: 'watch/providers' })
  return {
    duracao: tipo === 'serie' ? (d.episode_run_time?.[0] ?? null) : (d.runtime ?? null),
    provedores: provedoresDaRegiao(d['watch/providers']),
  }
}

export async function ondeAssistir(tipo, id) {
  try {
    return provedoresDaRegiao(await tmdb(`${TIPOS[tipo]}/${id}/watch/providers`, {}, null))
  } catch {
    return null
  }
}

/*
 * Série na Descobrir: onde assistir + qual episódio saiu naquele dia.
 * Detalhes da série já trazem os streamings (append) e a última temporada exibida;
 * a temporada diz quais episódios foram ao ar na data. Duas consultas, em cache.
 *   episodio: "T1 · E5" (um) ou "T1 · E1–8" (vários no mesmo dia), ou null
 *   episodioAlvo: { temporada, episodio } — o primeiro do dia, para abrir a série nele
 */
export async function novidadeDaSerie(id, data) {
  try {
    const d = await tmdb(`tv/${id}`, { append_to_response: 'watch/providers' })
    const provedores = provedoresDaRegiao(d['watch/providers'])
    const temporada = d.last_episode_to_air?.season_number
    if (!temporada) return { provedores, episodio: null, episodioAlvo: null }
    const s = await tmdb(`tv/${id}/season/${temporada}`).catch(() => null)
    const doDia = (s?.episodes || []).filter((e) => e.air_date === data).map((e) => e.episode_number).sort((a, b) => a - b)
    if (!doDia.length) return { provedores, episodio: null, episodioAlvo: null }
    const numeros = doDia.length === 1 ? `E${doDia[0]}` : `E${doDia[0]}–${doDia[doDia.length - 1]}`
    return { provedores, episodio: `T${temporada} · ${numeros}`, episodioAlvo: { temporada, episodio: doDia[0] } }
  } catch {
    return { provedores: null, episodio: null, episodioAlvo: null }
  }
}

/* Em alta na semana — tipo: 'filme' | 'serie' | 'todos' */
/*
 * Populares no Brasil (admin: fila de títulos sem dublagem). Uma página do TMDB
 * (20 títulos) por chamada; com dublagem em português costuma ser o que mais se procura.
 */
export async function popularesNoBrasil(tipo, pagina = 1) {
  const d = await tmdb(`discover/${TIPOS[tipo]}`, {
    include_adult: false,
    sort_by: 'popularity.desc',
    watch_region: paisAtual(),
    page: pagina,
    ...(tipo === 'serie' ? { without_genres: '10763,10766,10767' } : {}), // sem jornal/novela/talk show
  })
  return {
    itens: (d.results || []).filter((x) => x.poster_path).map((x) => normalizar(x, tipo)),
    totalPaginas: Math.min(Number(d.total_pages || 1), 500),
  }
}

export async function emAlta(tipo = 'todos') {
  const alvo = tipo === 'todos' ? 'all' : TIPOS[tipo]
  const d = await tmdb(`trending/${alvo}/week`)
  const itens = (d.results || []).filter(
    (x) => tipo !== 'todos' || ['movie', 'tv'].includes(x.media_type),
  )
  return comPosterPrimeiro(itens.map((x) => normalizar(x, tipo === 'todos' ? undefined : tipo)))
}
