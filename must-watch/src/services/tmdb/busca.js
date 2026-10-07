/*
 Busca: títulos, diretores, atores, palavras-chave e gêneros.
*/
import { tmdb } from './cliente.js'
import { comPosterPrimeiro, normalizar } from './formato.js'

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

/* Atores/atrizes que batem com o texto */
export async function buscarAtores(texto) {
  if (texto.trim().length < 3) return []
  try {
    const d = await tmdb('search/person', { query: texto, include_adult: false })
    return (d.results || [])
      .filter((p) => p.known_for_department === 'Acting')
      .slice(0, 6)
      .map((p) => ({ id: p.id, nome: p.name, foto: p.profile_path ?? null }))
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
