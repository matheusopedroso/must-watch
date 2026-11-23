/*
 Formato único: normalizar() transforma filme ou série do TMDB no mesmo objeto do app.
*/
import { TIPOS, chaveDe } from '@/utils/midia'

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
    adulto: item.adult === true,
    sinopse: item.overview || '',
    generos: (item.genres || []).map((g) => g.name),
    generoIds: item.genre_ids || (item.genres || []).map((g) => g.id),
    // de onde é a obra (a voz original brasileira: utils/vozOriginal.js)
    idioma: item.original_language || null,
    paises: Array.isArray(item.origin_country) ? item.origin_country : [],
  }
}

/* Pôster primeiro, sem pôster por último (mantém a ordem original dentro de cada grupo) */
export const comPosterPrimeiro = (l) => [...l.filter((m) => m.poster), ...l.filter((m) => !m.poster)]
