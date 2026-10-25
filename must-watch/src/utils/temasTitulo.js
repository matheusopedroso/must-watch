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

/*
 * "Descobrir por palavra-chave" (seção da aba Detalhes): TODAS as palavras-chave do título, não só
 * as traduzidas — com o nome em português quando o app tem a tradução, senão o do TMDB (em
 * inglês). Sem repetir o rótulo e sem o que já é gênero. → [{ id, nome, traduzida }]
 * Ver todas é livre; abrir os títulos de uma é do plano pago (recurso 'palavrasChave').
 */
export const MAX_PALAVRAS = 24

export function palavrasChave(keywords, { generos = [], max = MAX_PALAVRAS } = {}) {
  const lista = Array.isArray(keywords?.keywords) ? keywords.keywords : Array.isArray(keywords?.results) ? keywords.results : []
  const jaVistos = new Set(generos.map(normal))
  const palavras = []
  for (const k of lista) {
    if (!k?.id || !k.name) continue
    const traducao = TEMAS_TMDB[normal(k.name)]
    const nome = traducao || String(k.name).trim()
    if (jaVistos.has(normal(nome))) continue
    jaVistos.add(normal(nome))
    palavras.push({ id: Number(k.id), nome, traduzida: Boolean(traducao) })
    if (palavras.length >= max) break
  }
  return palavras
}
