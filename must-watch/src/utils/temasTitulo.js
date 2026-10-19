/*
 * Temas do título (seção "Temas" na aba Detalhes): as palavras-chave do TMDB que têm tradução
 * em src/dados/temasTmdb.js, na ordem do TMDB, sem repetir o rótulo e sem o que já é gênero.
 * Vêm na mesma consulta dos detalhes (append "keywords"). Testes em tests/temas-logo.test.mjs.
 */
import { TEMAS_TMDB } from '@/dados/temasTmdb'

export const MAX_TEMAS = 8

const normal = (t) => String(t || '').trim().toLowerCase()

/* resposta do TMDB → [{ id, nome }]: filme traz { keywords: [] }, série { results: [] } */
export function temasDoTitulo(keywords, { generos = [], max = MAX_TEMAS } = {}) {
  const lista = Array.isArray(keywords?.keywords) ? keywords.keywords : Array.isArray(keywords?.results) ? keywords.results : []
  const jaVistos = new Set(generos.map(normal))
  const temas = []
  for (const k of lista) {
    const nome = TEMAS_TMDB[normal(k?.name)]
    if (!nome || !k.id || jaVistos.has(normal(nome))) continue
    jaVistos.add(normal(nome))
    temas.push({ id: Number(k.id), nome })
    if (temas.length >= max) break
  }
  return temas
}
