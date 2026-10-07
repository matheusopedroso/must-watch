/*
 Conteúdo ligado a um título: coleção (franquia), mais deste elenco,
 extras do carrossel da Início (arte da semana) e títulos relacionados.
*/
import { TIPOS } from '@/utils/midia'
import { tmdb } from './cliente.js'
import { classificacaoFilme, classificacaoSerie } from './detalhes.js'
import { normalizar } from './formato.js'

/*
 * Coleção (franquia) de um filme: todos os filmes dela em ordem de lançamento.
 * { nome, itens: [midia] } — 1 consulta, em cache.
 */
const colecaoCache = new Map()
export async function filmesDaColecao(colecaoId) {
  if (!colecaoCache.has(colecaoId)) {
    colecaoCache.set(colecaoId, tmdb(`collection/${colecaoId}`).then((d) => ({
      nome: d?.name || '',
      itens: (d?.parts || [])
        .filter((x) => x.poster_path)
        .sort((a, b) => String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')))
        .map((x) => normalizar(x, 'filme')),
    })).catch((e) => { colecaoCache.delete(colecaoId); throw e }))
  }
  return colecaoCache.get(colecaoId)
}

/*
 * Mais deste elenco: outras obras dos atores principais (até 3), mais populares
 * primeiro, sem repetir e sem o próprio título. 1 consulta por ator, em cache.
 */
const creditosPessoaCache = new Map()
async function creditosDaPessoa(pessoaId) {
  if (!creditosPessoaCache.has(pessoaId)) {
    creditosPessoaCache.set(pessoaId, tmdb(`person/${pessoaId}/combined_credits`).then((d) => d?.cast || []).catch(() => []))
  }
  return creditosPessoaCache.get(pessoaId)
}
export async function obrasDoElenco(atores = [], chaveAtual = '') {
  const listas = await Promise.all(atores.slice(0, 3).map((a) => creditosDaPessoa(a.id)))
  const vistos = new Set([chaveAtual])
  return listas.flat()
    .filter((x) => x.poster_path && !x.adult && (x.media_type === 'movie' || x.media_type === 'tv'))
    // participações em talk shows/noticiários inflam a lista: fica só quem tem papel de verdade
    .filter((x) => !(x.media_type === 'tv' && /^(self|himself|herself|host)/i.test(String(x.character || ''))))
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .map((x) => normalizar(x))
    .filter((m) => (vistos.has(m.chave) ? false : vistos.add(m.chave)))
    .slice(0, 20)
}

/*
 * Extras do carrossel da Início, numa consulta só por título (em cache):
 *   poster: pôster sem o nome da obra (imagens sem idioma, com boa resolução), trocado
 *           a cada 7 dias entre as 5 mais votadas — null se o título não tiver;
 *   classificacao: { codigo, pais } (Brasil; senão EUA) — null se não houver.
 */
const extrasCarrosselCache = new Map()
export function extrasDoCarrossel(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!extrasCarrosselCache.has(chave)) {
    const ehSerie = tipo === 'serie'
    extrasCarrosselCache.set(chave, tmdb(`${TIPOS[tipo]}/${id}`, {
      append_to_response: ehSerie ? 'images,content_ratings' : 'images,release_dates',
      include_image_language: 'null',
    })
      .then((d) => ({
        posters: (d?.images?.posters || [])
          .filter((p) => p.file_path && !p.iso_639_1 && p.width >= 500)
          .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0))
          .slice(0, 5)
          .map((p) => p.file_path),
        classificacao: ehSerie ? classificacaoSerie(d?.content_ratings) : classificacaoFilme(d?.release_dates),
      }))
      .catch(() => ({ posters: [], classificacao: null })))
  }
  return extrasCarrosselCache.get(chave).then(({ posters, classificacao }) => ({
    poster: posterDaSemana(posters, chave),
    classificacao,
  }))
}

/*
 * Arte da semana: escolhe entre as melhores de forma fixa por 7 dias (a mesma obra não
 * muda de cara a cada visita) e outra na semana seguinte — sem consulta a mais.
 */
export const semanaAtual = () => {
  const hoje = new Date()
  const diaLocal = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) / 86400000 // dias desde 1970 (meia-noite daqui)
  return Math.floor(diaLocal / 7)
}
function posterDaSemana(posters, chave) {
  if (!posters.length) return null
  let h = 0
  for (const c of `${semanaAtual()}|${chave}`) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return posters[h % posters.length]
}

/*
 * Títulos que você pode gostar: recomendações do TMDB para o título (o que quem viu
 * este também viu); se vierem vazias, os "similares" (mesmos gêneros/palavras-chave).
 * Só com pôster, até 20. Em cache por título.
 */
const relacionadosCache = new Map()
export async function titulosRelacionados(tipo, id) {
  const chave = `${tipo}:${id}`
  if (relacionadosCache.has(chave)) return relacionadosCache.get(chave)
  const caminho = `${TIPOS[tipo]}/${id}`
  const limpar = (d) => (d?.results || []).filter((x) => x.poster_path).slice(0, 20).map((x) => normalizar(x, tipo))
  let lista = limpar(await tmdb(`${caminho}/recommendations`).catch(() => null))
  if (!lista.length) lista = limpar(await tmdb(`${caminho}/similar`).catch(() => null))
  relacionadosCache.set(chave, lista)
  return lista
}
