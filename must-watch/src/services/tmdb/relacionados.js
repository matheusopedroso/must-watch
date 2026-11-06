/*
 Conteúdo ligado a um título: coleção (franquia), mais deste elenco,
 extras do carrossel da Início (arte da semana) e títulos relacionados.
*/
import { TIPOS } from '@/utils/midia'
import { escolherDaSemana, semanaAtual } from '@/utils/semana'
import { tmdb } from './cliente.js'
import { classificacaoFilme, classificacaoSerie } from './detalhes.js'
import { normalizar } from './formato.js'
import { escolherLogos } from '@/utils/logoTitulo'

/*
 * A coleção do TMDB (a franquia: "Harry Potter: Coleção") com tudo o que a página da franquia usa
 * (views/FranquiaView.vue): nome, sinopse, pôster, cena e os filmes em ordem de lançamento, cada um
 * já no formato do app e com a data completa (para separar o que ainda não estreou). 1 consulta, em
 * cache: a seção "Coleção" da página do filme (filmesDaColecao) usa a mesma.
 */
/*
 * Procura franquias (coleções do TMDB) pelo nome: "Star Wars", "Velozes". 1 consulta (search/collection),
 * em cache por texto. → [{ id, nome, poster, fundo }] (as sem pôster nem cena ficam de fora)
 */
const buscaFranquiaCache = new Map()
export function buscarFranquias(texto) {
  const termo = String(texto || '').trim().toLowerCase()
  if (termo.length < 2) return Promise.resolve([])
  if (!buscaFranquiaCache.has(termo)) {
    buscaFranquiaCache.set(termo, tmdb('search/collection', { query: termo }).then((d) => (d?.results || [])
      .filter((c) => c.poster_path || c.backdrop_path)
      .slice(0, 12)
      .map((c) => ({ id: c.id, nome: c.name || '', poster: c.poster_path || null, fundo: c.backdrop_path || null })))
      .catch((e) => { buscaFranquiaCache.delete(termo); throw e }))
  }
  return buscaFranquiaCache.get(termo)
}

const colecaoCache = new Map()
export function franquiaDoTmdb(colecaoId) {
  const id = Number(colecaoId)
  if (!colecaoCache.has(id)) {
    colecaoCache.set(id, tmdb(`collection/${id}`).then((d) => ({
      id,
      nome: d?.name || '',
      sinopse: d?.overview || '',
      poster: d?.poster_path || null,
      fundo: d?.backdrop_path || null,
      filmes: (d?.parts || [])
        .filter((x) => x.poster_path)
        .sort((a, b) => String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')))
        .map((x) => ({ ...normalizar(x, 'filme'), data: x.release_date || '' })),
    })).catch((e) => { colecaoCache.delete(id); throw e }))
  }
  return colecaoCache.get(id)
}

/*
 * Um título com o que a coleção do Must Watch guarda (utils/colecoes.js → tituloDaColecao): nota,
 * votos, gêneros e a data completa. Só o admin usa, ao publicar a coleção (1 consulta leve por
 * título, em cache); quem abre a coleção depois não consulta nada.
 */
const dadosCache = new Map()
export function dadosParaColecao(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!dadosCache.has(chave)) {
    dadosCache.set(chave, tmdb(`${TIPOS[tipo]}/${id}`).then((d) => ({
      ...normalizar(d, tipo),
      data: (tipo === 'serie' ? d?.first_air_date : d?.release_date) || '',
    })).catch((e) => { dadosCache.delete(chave); throw e }))
  }
  return dadosCache.get(chave)
}

/* os filmes da coleção, para a seção "Coleção" da página do filme: { nome, itens } */
export async function filmesDaColecao(colecaoId) {
  const f = await franquiaDoTmdb(colecaoId)
  return { nome: f.nome, itens: f.filmes }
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
 *   fundo:  cena larga sem texto, pela mesma regra e da MESMA consulta (o append já traz
 *           images.backdrops) — é o que o banner das Sugestões usa;
 *   classificacao: { codigo, pais } (Brasil; senão EUA) — null se não houver;
 *   logos:  as logos que dizem o nome do Brasil (utils/logoTitulo.js), para o banner da Início
 *           mostrar a logo no lugar do nome — por isso pede também as imagens em pt e en (os
 *           pôsteres e as cenas continuam só os sem idioma).
 */
const extrasCarrosselCache = new Map()

/* a consulta crua, compartilhada: quem já viu a Início não gasta request nenhum aqui */
function imagensDoTitulo(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!extrasCarrosselCache.has(chave)) {
    const ehSerie = tipo === 'serie'
    extrasCarrosselCache.set(chave, tmdb(`${TIPOS[tipo]}/${id}`, {
      append_to_response: ehSerie ? 'images,content_ratings' : 'images,release_dates',
      include_image_language: 'null,pt,en',
    })
      .then((d) => ({
        posters: (d?.images?.posters || [])
          .filter((p) => p.file_path && !p.iso_639_1 && p.width >= 500)
          .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0))
          .slice(0, 5)
          .map((p) => p.file_path),
        // a mesma consulta já traz as cenas: o banner não custa request nenhum a mais
        // as de 1920 px ou mais primeiro: o banner do topo da Início ocupa a tela inteira
        fundos: (d?.images?.backdrops || [])
          .filter((b) => b.file_path && !b.iso_639_1 && b.width >= 1280)
          .sort((a, b) => Number(b.width >= 1920) - Number(a.width >= 1920)
            || (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0))
          .slice(0, 5)
          .map((b) => b.file_path),
        padrao: d?.backdrop_path || null,
        classificacao: ehSerie ? classificacaoSerie(d?.content_ratings) : classificacaoFilme(d?.release_dates),
        logos: escolherLogos(d?.images?.logos, {
          titulo: ehSerie ? d?.name : d?.title,
          tituloOriginal: ehSerie ? d?.original_name : d?.original_title,
          idiomaOriginal: d?.original_language,
        }),
      }))
      .catch(() => ({ posters: [], fundos: [], padrao: null, classificacao: null, logos: [] })))
  }
  return extrasCarrosselCache.get(chave)
}

export function extrasDoCarrossel(tipo, id) {
  const chave = `${tipo}:${id}`
  return imagensDoTitulo(tipo, id).then(({ posters, fundos, padrao, classificacao, logos }) => ({
    poster: posterDaSemana(posters, chave),
    fundo: escolherDaSemana(fundos, `f:${chave}`) || padrao,
    classificacao,
    logos,
  }))
}

/*
 * O MELHOR pôster sem o nome da obra — a capa de lista (utils/capaLista.js) usa este.
 *
 * Mesma consulta do carrossel, mesmo cache: para quem já passou pela Início, não custa
 * request nenhum. A diferença é que aqui NÃO há rodízio semanal — capa de lista que troca
 * sozinha toda semana é defeito, não novidade. `null` quando o título não tem arte limpa,
 * e aí quem chama fica com o pôster normal.
 */
export const posterSemTitulo = (tipo, id) =>
  imagensDoTitulo(tipo, id).then(({ posters }) => posters[0] || null).catch(() => null)

/*
 * Só a cena de um título (campo backdrop_path), numa consulta leve e em cache.
 * É o que a faixa "Com a voz de…" usa: o documento de destaques só guarda pôster
 * (functions/destaques.js) e o backdrop não está em lugar nenhum do Firestore, então a
 * cena vem do TMDB — uma consulta por título, guardada no aparelho pelo cache do cliente.
 */
const cenaCache = new Map()
export function cenaDoTitulo(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!cenaCache.has(chave)) {
    cenaCache.set(chave, tmdb(`${TIPOS[tipo]}/${id}`)
      .then((d) => d?.backdrop_path || null)
      .catch(() => null))
  }
  return cenaCache.get(chave)
}

/*
 * Todas as cenas (backdrops) do título, sem texto e com texto em português e inglês: as opções
 * do "Trocar banner" (composables/useBannerTitulo.js). 1 consulta, só quando o modal abre, em
 * cache por título. Falhou → [] (o modal diz que não há cenas).
 */
const cenasTodasCache = new Map()
export function todasAsCenas(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!cenasTodasCache.has(chave)) {
    cenasTodasCache.set(chave, tmdb(`${TIPOS[tipo]}/${id}/images`, { include_image_language: 'null,pt,en' })
      .then((d) => d?.backdrops || [])
      .catch(() => { cenasTodasCache.delete(chave); return [] }))
  }
  return cenasTodasCache.get(chave)
}

/* as cenas de uma lista de títulos ({ chave, tipo, id }) → { chave: caminho | null } */
export async function cenasDosTitulos(itens = []) {
  const alvos = itens.filter((i) => i?.chave && i.tipo && i.id)
  const cenas = await Promise.all(alvos.map((i) => cenaDoTitulo(i.tipo, i.id)))
  return Object.fromEntries(alvos.map((i, k) => [i.chave, cenas[k]]))
}

/*
 * Arte da semana: escolhe entre as melhores de forma fixa por 7 dias (a mesma obra não
 * muda de cara a cada visita) e outra na semana seguinte — sem consulta a mais.
 */
export { semanaAtual } // regra em utils/semana.js (testada)
const posterDaSemana = (posters, chave) => escolherDaSemana(posters, chave)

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

/*
 * "Parecidos com" (página O que ver): os similares do TMDB (mesmos gêneros e palavras-chave),
 * que dão outra lista que as recomendações; vazios, as recomendações. Até 20, em cache por título.
 */
const similaresCache = new Map()
export async function titulosSimilares(tipo, id) {
  const chave = `${tipo}:${id}`
  if (similaresCache.has(chave)) return similaresCache.get(chave)
  const caminho = `${TIPOS[tipo]}/${id}`
  const limpar = (d) => (d?.results || []).filter((x) => x.poster_path).slice(0, 20).map((x) => normalizar(x, tipo))
  let lista = limpar(await tmdb(`${caminho}/similar`).catch(() => null))
  if (!lista.length) lista = await titulosRelacionados(tipo, id)
  similaresCache.set(chave, lista)
  return lista
}

/*
 * A classificação indicativa de um título (a do Brasil; sem ela, a americana) → o código ("12",
 * "PG-13") ou null. Uma consulta leve por título, em cache: o "O que ver" confere só os que vão
 * para a tela, e só quando a pessoa escolheu uma idade.
 */
const classificacaoCache = new Map()
export function codigoDaClassificacao(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!classificacaoCache.has(chave)) {
    const pedido = tipo === 'serie'
      ? tmdb(`tv/${id}/content_ratings`).then((d) => classificacaoSerie(d)?.codigo ?? null)
      : tmdb(`movie/${id}/release_dates`).then((d) => classificacaoFilme(d)?.codigo ?? null)
    classificacaoCache.set(chave, pedido.catch(() => { classificacaoCache.delete(chave); return null }))
  }
  return classificacaoCache.get(chave)
}
