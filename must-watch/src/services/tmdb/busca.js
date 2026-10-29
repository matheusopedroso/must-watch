/*
 Busca: títulos, diretores, atores, palavras-chave e gêneros.
*/
import { tmdb } from './cliente.js'
import { comPosterPrimeiro, normalizar } from './formato.js'
import { escolherFilme } from '@/utils/letterboxd'
import { alvoDoFind } from '@/utils/codigoExterno'
import { TIPOS } from '@/utils/midia'

/*
 * Um filme pelo título e ano de outro site (importar do Letterboxd). Primeiro a busca com o
 * ano; só se vier vazia, sem o ano (a escolha entre os resultados: utils/letterboxd.js).
 * Devolve o filme normalizado ou null.
 */
export async function procurarFilme(nome, ano) {
  const consulta = (extra) => tmdb('search/movie', { query: nome, include_adult: false, ...extra })
    .then((d) => (d.results || []).map((x) => normalizar(x, 'filme')))
  const comAno = ano ? await consulta({ primary_release_year: ano }) : []
  if (comAno.length) return escolherFilme(comAno, [], nome, ano)
  return escolherFilme([], await consulta({}), nome, ano)
}

/* Uma série pelo nome e ano (importar lista): o mesmo critério do filme */
export async function procurarSerie(nome, ano) {
  const consulta = (extra) => tmdb('search/tv', { query: nome, include_adult: false, ...extra })
    .then((d) => (d.results || []).map((x) => normalizar(x, 'serie')))
  const comAno = ano ? await consulta({ first_air_date_year: ano }) : []
  if (comAno.length) return escolherFilme(comAno, [], nome, ano)
  return escolherFilme([], await consulta({}), nome, ano)
}

/*
 * Um pedido da importação de lista (utils/importarLista.js): pelo código do IMDb quando vier (o
 * /find do TMDB, exato); senão pelo nome e ano — filme primeiro (série, se o CSV disse que é).
 */
export async function procurarTitulo({ nome, ano, imdb, tipo } = {}) {
  if (imdb) {
    const [m] = await acharPorCodigo({ fonte: 'imdb', codigo: imdb }).catch(() => [])
    if (m) return m
  }
  if (!nome) return null
  if (tipo === 'serie') return (await procurarSerie(nome, ano)) || procurarFilme(nome, ano)
  return (await procurarFilme(nome, ano)) || procurarSerie(nome, ano)
}

/*
 * Um título pelo código/link de outro site (utils/codigoExterno.js): IMDb pelo /find do TMDB,
 * link do TMDB direto. Código de episódio do IMDb traz a série. → [mídia] (vazio se não achou)
 */
export async function acharPorCodigo(codigo) {
  if (codigo?.fonte === 'tmdb') {
    const d = await tmdb(`${TIPOS[codigo.tipo]}/${codigo.id}`).catch(() => null)
    return d?.id ? [normalizar(d, codigo.tipo)] : []
  }
  if (codigo?.fonte !== 'imdb') return []
  const alvo = alvoDoFind(await tmdb(`find/${codigo.codigo}`, { external_source: 'imdb_id' }))
  if (!alvo) return []
  if (alvo.tipo === 'episodio') {
    const d = await tmdb(`tv/${alvo.serieId}`).catch(() => null)
    return d?.id ? [normalizar(d, 'serie')] : []
  }
  return [normalizar(alvo.item, alvo.tipo)]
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

/* franquias (as coleções do TMDB) pelo nome: o admin põe na faixa Coleções da Início */
export async function buscarFranquias(texto) {
  const d = await tmdb('search/collection', { query: texto, include_adult: false })
  return (d.results || []).map((c) => ({ id: c.id, nome: c.name, poster: c.poster_path || null, fundo: c.backdrop_path || null }))
}

/* os títulos pelos quais a pessoa é conhecida (vêm na própria busca): "Matrix · John Wick" */
const conhecidaPor = (p) => (p.known_for || []).map((t) => t.title || t.name).filter(Boolean).slice(0, 2)

/* Pessoas conhecidas por dirigir que batem com o texto */
export async function buscarDiretores(texto) {
  if (texto.trim().length < 3) return []
  try {
    const d = await tmdb('search/person', { query: texto, include_adult: false })
    return (d.results || [])
      .filter((p) => p.known_for_department === 'Directing')
      .slice(0, 4)
      .map((p) => ({ id: p.id, nome: p.name, foto: p.profile_path ?? null, conhecidaPor: conhecidaPor(p) }))
  } catch {
    return []
  }
}

/* Atores/atrizes que batem com o texto */
export async function buscarAtores(texto) {
  if (texto.trim().length < 3) return []
  try {
    const d = await tmdb('search/person', { query: texto, include_adult: false })
    return (d.results || [])
      .filter((p) => p.known_for_department === 'Acting')
      .slice(0, 6)
      .map((p) => ({ id: p.id, nome: p.name, foto: p.profile_path ?? null, conhecidaPor: conhecidaPor(p) }))
  } catch {
    return []
  }
}

/* Palavras-chave (keywords) que batem com o texto */
export async function buscarPalavrasChave(texto) {
  if (texto.trim().length < 2) return []
  try {
    const d = await tmdb('search/keyword', { query: texto })
    return (d.results || []).slice(0, 6).map((k) => ({ id: k.id, nome: k.name }))
  } catch {
    return []
  }
}

/* Gêneros conhecidos pelo catálogo do aplicativo que podem ser pesquisados por nome. */
const GENEROS_BUSCA = [
  { id: 28, nome: 'Ação' },
  { id: 12, nome: 'Aventura' },
  { id: 16, nome: 'Animação' },
  { id: 35, nome: 'Comédia' },
  { id: 80, nome: 'Crime' },
  { id: 99, nome: 'Documentário' },
  { id: 18, nome: 'Drama' },
  { id: 10751, nome: 'Família' },
  { id: 14, nome: 'Fantasia' },
  { id: 36, nome: 'História' },
  { id: 27, nome: 'Terror' },
  { id: 10402, nome: 'Música' },
  { id: 9648, nome: 'Mistério' },
  { id: 10749, nome: 'Romance' },
  { id: 878, nome: 'Ficção científica' },
  { id: 53, nome: 'Suspense' },
  { id: 10752, nome: 'Guerra' },
  { id: 37, nome: 'Faroeste' },
]

const semAcentos = (valor) =>
  String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export function buscarGeneros(texto) {
  const q = semAcentos(texto)
  if (q.length < 2) return []
  return GENEROS_BUSCA
    .filter((g) => semAcentos(g.nome).includes(q))
    .slice(0, 6)
    .map((g) => ({ ...g, tipo: 'genero' }))
}
