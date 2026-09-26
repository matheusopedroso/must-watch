/*
  Toda comunicação com o TMDB (e o OMDb) fica aqui.
  As telas nunca recebem os dados crus da API: tudo passa por normalizar(),
  que devolve o MESMO formato para filmes e séries.
*/
import { TIPOS, chaveDe } from '@/utils/midia'

const TMDB_KEY = import.meta.env.VITE_TMDB_KEY
const OMDB_KEY = import.meta.env.VITE_OMDB_KEY
const BASE = 'https://api.themoviedb.org/3'

const TAMANHOS = {
  p: 'https://image.tmdb.org/t/p/w92', // miniaturas e logos
  m: 'https://image.tmdb.org/t/p/w185', // capas de lista, fotos de elenco
  g: 'https://image.tmdb.org/t/p/w500', // pôsteres
}
export const imagem = (caminho, tamanho = 'g') => (caminho ? TAMANHOS[tamanho] + caminho : null)

export const temChave = () => Boolean(TMDB_KEY)

/* Chamada genérica — parâmetros vazios são ignorados */
export async function tmdb(caminho, params = {}, idioma = 'pt-BR') {
  const url = new URL(`${BASE}/${caminho}`)
  url.searchParams.set('api_key', TMDB_KEY)
  if (idioma) url.searchParams.set('language', idioma)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  }
  const resposta = await fetch(url)
  if (!resposta.ok) throw new Error(`TMDB ${resposta.status}`)
  return resposta.json()
}

/* ═══ FORMATO ÚNICO ═══ */
/*
  Recebe um item do TMDB (filme ou série) e devolve:
  { chave, tipo, id, titulo, tituloOriginal, ano, poster, fundo, nota, votos,
    popularidade, sinopse, generos, generoIds }
  tipoForcado ('filme' | 'serie') é usado quando a resposta não traz media_type.
*/
export function normalizar(item, tipoForcado) {
  const tipoApi = tipoForcado ? TIPOS[tipoForcado] : item.media_type
  const tipo = tipoApi === 'tv' ? 'serie' : 'filme'
  const ehSerie = tipo === 'serie'
  const data = ehSerie ? item.first_air_date : item.release_date
  return {
    chave: chaveDe(tipo, item.id),
    tipo,
    id: item.id,
    titulo: ehSerie ? item.name : item.title,
    tituloOriginal: ehSerie ? item.original_name : item.original_title,
    ano: data ? data.slice(0, 4) : null,
    poster: item.poster_path ?? null,
    fundo: item.backdrop_path ?? null,
    nota: item.vote_average ? Number(item.vote_average.toFixed(1)) : null,
    votos: item.vote_count ?? 0,
    popularidade: item.popularity ?? 0,
    sinopse: item.overview || '',
    generos: (item.genres || []).map((g) => g.name),
    generoIds: item.genre_ids || (item.genres || []).map((g) => g.id),
  }
}

/* Pôster primeiro, sem pôster por último (mantém a ordem original dentro de cada grupo) */
const comPosterPrimeiro = (l) => [...l.filter((m) => m.poster), ...l.filter((m) => !m.poster)]

/* ═══ DETALHES COMPLETOS ═══ */
/*
  Uma única chamada ao TMDB traz tudo (append_to_response):
  elenco, classificação indicativa, onde assistir e, para séries, o id do IMDb.
*/
export async function detalhes(tipo, id) {
  const ehSerie = tipo === 'serie'
  const extras = ehSerie
    ? 'credits,content_ratings,watch/providers,external_ids'
    : 'credits,release_dates,watch/providers'
  const d = await tmdb(`${TIPOS[tipo]}/${id}`, { append_to_response: extras })
  const m = normalizar(d, tipo)

  // sem sinopse em português: tenta em inglês
  if (!m.sinopse) {
    try {
      const en = await tmdb(`${TIPOS[tipo]}/${id}`, {}, 'en-US')
      m.sinopse = en.overview || ''
    } catch {
      /* segue sem sinopse */
    }
  }

  m.duracao = ehSerie ? (d.episode_run_time?.[0] ?? null) : (d.runtime ?? null)
  if (ehSerie) {
    m.temporadas = d.number_of_seasons ?? null
    m.episodios = d.number_of_episodes ?? null
    m.emProducao = Boolean(d.in_production)
    m.temporadasDetalhes = (d.seasons || [])
      .filter((s) => Number(s.season_number) > 0)
      .map((s) => ({
        numero: s.season_number,
        nome: s.name,
        episodios: s.episode_count ?? 0,
        estreia: s.air_date || null,
        poster: s.poster_path || null,
      }))
  }
  m.imdb = ehSerie ? (d.external_ids?.imdb_id ?? null) : (d.imdb_id ?? null)
  m.classificacao = ehSerie
    ? classificacaoSerie(d.content_ratings)
    : classificacaoFilme(d.release_dates)
  m.provedores = provedoresBR(d['watch/providers'])
  m.elenco = (d.credits?.cast || []).slice(0, 10).map((p) => ({
    nome: p.name,
    personagem: p.character || null,
    foto: p.profile_path ?? null,
  }))
  // filmes: diretor(es) · séries: criador(es)
  m.direcao = ehSerie
    ? (d.created_by || []).map((p) => p.name)
    : (d.credits?.crew || []).filter((p) => p.job === 'Director').map((p) => p.name)
  m.notaImdb = await notaImdb(m.imdb)
  return m
}

/* Classificação indicativa: Brasil primeiro, Estados Unidos como reserva */
function classificacaoFilme(releaseDates) {
  const resultados = releaseDates?.results || []
  for (const pais of ['BR', 'US']) {
    const bloco = resultados.find((x) => x.iso_3166_1 === pais)
    const rd = bloco?.release_dates?.find((x) => x.certification)
    if (rd) return { codigo: rd.certification, descritores: rd.descriptors || [], pais }
  }
  return null
}
function classificacaoSerie(contentRatings) {
  const resultados = contentRatings?.results || []
  for (const pais of ['BR', 'US']) {
    const r = resultados.find((x) => x.iso_3166_1 === pais && x.rating)
    if (r) return { codigo: r.rating, descritores: r.descriptors || [], pais }
  }
  return null
}

/* Onde assistir no Brasil, já separado por tipo de acesso */
function provedoresBR(watchProviders) {
  const br = watchProviders?.results?.BR
  if (!br) return null
  const mapear = (lista) =>
    (lista || []).map((p) => ({ id: p.provider_id, nome: p.provider_name, logo: p.logo_path }))
  return {
    assinatura: mapear(br.flatrate),
    gratis: mapear(br.free),
    anuncios: mapear(br.ads),
    aluguel: mapear(br.rent),
    compra: mapear(br.buy),
  }
}

async function notaImdb(imdbId) {
  if (!OMDB_KEY || !imdbId) return null
  try {
    const r = await fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=${OMDB_KEY}`)
    const o = await r.json()
    return o.imdbRating && o.imdbRating !== 'N/A' ? o.imdbRating : null
  } catch {
    return null
  }
}

/* ═══ LISTAGENS ═══ */

/*
  Discover (usado pela Sessão do dia).
  Atenção: filmes e séries usam nomes de filtro diferentes no TMDB,
  ex.: primary_release_date.gte (filme) × first_air_date.gte (série).
*/
const temporadasCache = new Map()
const seriesResumoCache = new Map()

/* Resumo leve para a área "Continuar assistindo": não busca elenco, provedores ou OMDb. */
export async function resumoSerie(id) {
  const chave = Number(id)
  if (seriesResumoCache.has(chave)) return seriesResumoCache.get(chave)

  const d = await tmdb(`tv/${chave}`)
  const resumo = {
    id: chave,
    name: d.name || d.original_name || `Série ${chave}`,
    poster_path: d.poster_path || null,
    seasons: (d.seasons || []).map((s) => ({
      season_number: Number(s.season_number),
      episode_count: Number(s.episode_count || 0),
      air_date: s.air_date || null,
    })),
  }
  seriesResumoCache.set(chave, resumo)
  return resumo
}


/* Episódios de uma temporada de série — carregados sob demanda para não pesar a página. */
export async function episodiosDaTemporada(id, numero) {
  const chave = `${id}:${numero}`
  if (temporadasCache.has(chave)) return temporadasCache.get(chave)

  const d = await tmdb(`tv/${id}/season/${numero}`)
  const episodios = (d.episodes || []).map((e) => ({
    id: e.id,
    numero: e.episode_number,
    temporada: e.season_number,
    nome: e.name || `Episódio ${e.episode_number}`,
    sinopse: e.overview || '',
    data: e.air_date || null,
    imagem: e.still_path || null,
    nota: e.vote_average ? Number(e.vote_average.toFixed(1)) : null,
    duracao: e.runtime ?? null,
  }))

  temporadasCache.set(chave, episodios)
  return episodios
}

export async function descobrir(tipo, params = {}) {
  const d = await tmdb(`discover/${TIPOS[tipo]}`, { include_adult: false, ...params })
  return {
    midias: (d.results || []).map((x) => normalizar(x, tipo)),
    totalPaginas: d.total_pages || 1,
  }
}

/* Em alta na semana — tipo: 'filme' | 'serie' | 'todos' */
export async function emAlta(tipo = 'todos') {
  const alvo = tipo === 'todos' ? 'all' : TIPOS[tipo]
  const d = await tmdb(`trending/${alvo}/week`)
  const itens = (d.results || []).filter(
    (x) => tipo !== 'todos' || ['movie', 'tv'].includes(x.media_type),
  )
  return comPosterPrimeiro(itens.map((x) => normalizar(x, tipo === 'todos' ? undefined : tipo)))
}

/* Busca por título — traz filmes e séries juntos */
export async function buscar(texto, pagina = 1) {
  const d = await tmdb('search/multi', { query: texto, page: pagina, include_adult: false })
  const midias = (d.results || []).filter((x) => x.media_type === 'movie' || x.media_type === 'tv')
  return {
    midias: comPosterPrimeiro(midias.map((x) => normalizar(x))),
    totalPaginas: d.total_pages || 1,
    total: d.total_results || 0,
  }
}

/* Pessoas conhecidas por dirigir que batem com o texto */
export async function buscarDiretores(texto) {
  if (texto.trim().length < 3) return []
  try {
    const d = await tmdb('search/person', { query: texto, include_adult: false })
    return (d.results || [])
      .filter((p) => p.known_for_department === 'Directing')
      .slice(0, 4)
      .map((p) => ({ id: p.id, nome: p.name, foto: p.profile_path ?? null }))
  } catch {
    return []
  }
}

/* Obras dirigidas (filmes) ou criadas (séries) por uma pessoa — mais populares primeiro */
const obrasCache = new Map()
export async function obrasDoDiretor(pessoaId) {
  if (obrasCache.has(pessoaId)) return obrasCache.get(pessoaId)
  const d = await tmdb(`person/${pessoaId}/combined_credits`)
  const vistas = new Set()
  const obras = (d.crew || [])
    .filter((c) => c.job === 'Director' || c.job === 'Creator')
    .map((c) => normalizar(c))
    .filter((m) => !vistas.has(m.chave) && vistas.add(m.chave))
    .sort((a, b) => b.popularidade - a.popularidade)
  const resultado = comPosterPrimeiro(obras)
  obrasCache.set(pessoaId, resultado)
  return resultado
}

/* Streamings disponíveis no Brasil (para o filtro "Meus streamings") */
const provedoresCache = {}
export async function listaProvedores(tipo = 'filme') {
  if (provedoresCache[tipo]) return provedoresCache[tipo]
  try {
    const d = await tmdb(`watch/providers/${TIPOS[tipo]}`, { watch_region: 'BR' })
    provedoresCache[tipo] = (d.results || []).map((p) => ({
      id: p.provider_id,
      nome: p.provider_name,
      logo: p.logo_path,
      prioridade: p.display_priority ?? 999,
    }))
  } catch {
    provedoresCache[tipo] = []
  }
  return provedoresCache[tipo]
}
