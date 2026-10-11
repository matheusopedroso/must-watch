/*
 Listas por palavra-chave, por gênero e catálogo de provedores.
*/
import { TIPOS } from '@/utils/midia'
import { tmdb } from './cliente.js'
import { descobrir } from './descoberta.js'
import { comPosterPrimeiro } from './formato.js'
import { paisAtual } from '@/utils/regiao'

/* Filmes e séries de uma palavra-chave */
const obrasKeywordCache = new Map()
export async function obrasDaPalavraChave(keywordId) {
  const chaveCache = Number(keywordId)
  if (obrasKeywordCache.has(chaveCache)) return obrasKeywordCache.get(chaveCache)

  const [filmes, series] = await Promise.all([
    descobrir('filme', { with_keywords: chaveCache, sort_by: 'popularity.desc', page: 1 }),
    descobrir('serie', { with_keywords: chaveCache, sort_by: 'popularity.desc', page: 1 }),
  ])

  const vistas = new Set()
  const resultado = comPosterPrimeiro(
    [...filmes.midias, ...series.midias]
      .filter((m) => !vistas.has(m.chave) && vistas.add(m.chave))
      .sort((a, b) => b.popularidade - a.popularidade),
  ).slice(0, 24)

  obrasKeywordCache.set(chaveCache, resultado)
  return resultado
}

/* Filmes e séries de um gênero */
const obrasGeneroCache = new Map()
export async function obrasDoGenero(generoId) {
  const chaveCache = Number(generoId)
  if (obrasGeneroCache.has(chaveCache)) return obrasGeneroCache.get(chaveCache)

  const [filmes, series] = await Promise.all([
    descobrir('filme', { with_genres: chaveCache, sort_by: 'popularity.desc', page: 1 }),
    descobrir('serie', { with_genres: chaveCache, sort_by: 'popularity.desc', page: 1 }),
  ])

  const vistas = new Set()
  const resultado = comPosterPrimeiro(
    [...filmes.midias, ...series.midias]
      .filter((m) => !vistas.has(m.chave) && vistas.add(m.chave))
      .sort((a, b) => b.popularidade - a.popularidade),
  ).slice(0, 24)

  obrasGeneroCache.set(chaveCache, resultado)
  return resultado
}

/* Streamings disponíveis no Brasil (para o filtro "Meus streamings") */
const provedoresCache = {}
export async function listaProvedores(tipo = 'filme') {
  if (provedoresCache[tipo]) return provedoresCache[tipo]
  try {
    const d = await tmdb(`watch/providers/${TIPOS[tipo]}`, { watch_region: paisAtual() })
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
