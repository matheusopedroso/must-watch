/*
 * O pôster de um título que veio sem ele (importado do Letterboxd, do Trakt, pausas antigas):
 * buscado no TMDB uma vez só por sessão, com as consultas leves e em cache que o app já usa.
 * Usado pela grade de Perfil → Filmes / Séries
 * (composables/usePostersQueFaltam.js).
 */
import { resumoSerie } from '@/services/tmdb/series'
import { tmdb } from '@/services/tmdb/cliente'

const cache = new Map()

export function posterDoTitulo(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!cache.has(chave)) {
    const busca = (tipo === 'serie'
      ? resumoSerie(id).then((s) => s?.poster_path || null)
      : tmdb(`movie/${id}`).then((d) => d?.poster_path || null)
    ).catch(() => {
      cache.delete(chave) // falhou: deixa tentar de novo depois
      return null
    })
    cache.set(chave, busca)
  }
  return cache.get(chave)
}
