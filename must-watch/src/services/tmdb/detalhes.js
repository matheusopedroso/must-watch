/*
 Detalhes completos de um filme ou série (uma consulta com append_to_response):
 ficha técnica, classificação, provedores, trailers e notas externas (OMDb).
*/
import { lancamentosNaRegiao, videosComData } from '@/utils/novidadesTitulo'
import { sinopseDasTraducoes } from '@/utils/sinopseTraduzida'
import { TIPOS } from '@/utils/midia'
import { personagemPtBr } from '@/utils/personagem'
import { premiosPtBr } from '@/utils/premios'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { tmdb } from './cliente.js'
import { normalizar } from './formato.js'
import { idiomaAtual, paisAtual } from '@/utils/regiao'
import { guardarNota, lerNota } from '@/utils/cacheNotas'
import { escolherLogos } from '@/utils/logoTitulo'
import { temasDoTitulo } from '@/utils/temasTitulo'

/* ═══ DETALHES COMPLETOS ═══ */
/*
  Uma única chamada ao TMDB traz tudo (append_to_response):
  elenco, classificação indicativa, onde assistir e, para séries, o id do IMDb.
*/
/* Episódio "resumido" (próximo a estrear ou último que saiu) */
export function episodioResumo(e) {
  if (!e) return null
  return {
    temporada: Number(e.season_number),
    episodio: Number(e.episode_number),
    nome: e.name || null,
    data: e.air_date || null,
    imagem: e.still_path || null,
  }
}

// comNotas: false pula as notas externas (ex.: importação em lote, que não as usa)
/*
 * Cenas do título para a galeria do topo (celular): o banner primeiro, depois as
 * mais votadas sem texto, em 16:9 e com boa resolução. Até 8, sem repetir o banner.
 */
function cenasDe(backdrops = [], fundo = null) {
  const outras = (backdrops || [])
    .filter((b) => b.file_path && !b.iso_639_1 && b.file_path !== fundo && b.width >= 1280 && Math.abs(b.aspect_ratio - 1.778) < 0.05)
    .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0))
    .slice(0, 7)
    .map((b) => b.file_path)
  return [fundo, ...outras].filter(Boolean)
}

/* seção "Imagens" da página: até 10 cenas sem texto (só as sem idioma vêm na consulta),
   grandes e no formato de tela, as mais votadas primeiro */
export function galeriaDe(backdrops = [], max = 10) {
  const caminhos = (backdrops || [])
    .filter((b) => b.file_path && !b.iso_639_1 && b.width >= 1280 && Math.abs(b.aspect_ratio - 1.778) < 0.05)
    .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0))
    .map((b) => b.file_path)
  return [...new Set(caminhos)].slice(0, max)
}

export async function detalhes(tipo, id, { comNotas = true } = {}) {
  const ehSerie = tipo === 'serie'
  const extras = ehSerie
    ? 'credits,aggregate_credits,content_ratings,watch/providers,external_ids,videos,alternative_titles,images,keywords'
    : 'credits,release_dates,watch/providers,videos,alternative_titles,images,keywords'
  // videos: sem include_video_language viriam só os de pt-BR; pedimos também os
  // do idioma original (en) e os sem idioma, na mesma requisição.
  // images: as sem idioma (cenas sem texto: galerias, filtradas em cenasDe/galeriaDe) e as em
  // português e inglês, por causa das logos (utils/logoTitulo.js)
  // keywords: os temas (utils/temasTitulo.js) — tudo na mesma requisição
  const d = await tmdb(`${TIPOS[tipo]}/${id}`, { append_to_response: extras, include_video_language: 'pt,en,null', include_image_language: 'null,pt,en' })
  const m = normalizar(d, tipo)
  m.trailers = trailersDe(d.videos?.results)
  // aba Novidades (utils/novidadesTitulo.js): os vídeos com data, da mesma resposta
  m.videos = videosComData(d.videos?.results)
  m.cenas = cenasDe(d.images?.backdrops, m.fundo)
  m.galeria = galeriaDe(d.images?.backdrops) // seção "Imagens" (mesma consulta: nada a mais)
  m.titulosAlternativos = titulosAlternativosBr(d.alternative_titles, [m.titulo, m.tituloOriginal])
  // a logo no topo (só a que diz o nome do Brasil) e os temas: da mesma resposta
  m.logos = escolherLogos(d.images?.logos, { titulo: m.titulo, tituloOriginal: m.tituloOriginal, idiomaOriginal: d.original_language })
  m.temas = temasDoTitulo(d.keywords, { generos: m.generos })

  // sem sinopse em português do Brasil: a melhor das traduções (Portugal, inglês, original), avisando
  // a tela de onde veio (m.sinopseIdioma). 1 consulta, só nesse caso (utils/sinopseTraduzida.js)
  m.sinopseIdioma = null
  if (!m.sinopse) {
    try {
      const outra = sinopseDasTraducoes(await tmdb(`${TIPOS[tipo]}/${id}/translations`), { idiomaOriginal: d.original_language })
      if (outra) {
        m.sinopse = outra.texto
        m.sinopseIdioma = outra.rotulo
        m.sinopseLingua = outra.idioma.split('-')[0]
      }
    } catch {
      /* segue sem sinopse */
    }
  }

  m.duracao = ehSerie ? (d.episode_run_time?.[0] ?? null) : (d.runtime ?? null)
  // estreia (no Brasil, para filmes, quando houver): decide se o botão "Acompanhar" aparece em destaque
  m.dataLancamento = (ehSerie ? d.first_air_date : (estreiaNoBrasil(d.release_dates)?.slice(0, 10) || d.release_date)) || null
  // aba Novidades: a estreia nos cinemas e a chegada ao digital no Brasil, cada uma com a sua data
  if (!ehSerie) m.lancamentosBr = lancamentosNaRegiao(d.release_dates, paisAtual())
  if (ehSerie) {
    m.temporadas = d.number_of_seasons ?? null
    m.episodios = d.number_of_episodes ?? null
    m.emProducao = Boolean(d.in_production)
    m.status = d.status || null // 'Returning Series' | 'Ended' | 'Canceled' | ...
    m.proximoEpisodio = episodioResumo(d.next_episode_to_air)
    m.ultimoEpisodio = episodioResumo(d.last_episode_to_air)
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
  // filmes de uma franquia (ex.: "O Duende"): id e nome da coleção no TMDB
  m.colecao = !ehSerie && d.belongs_to_collection?.id
    ? { id: d.belongs_to_collection.id, nome: d.belongs_to_collection.name || '' }
    : null
  m.classificacao = ehSerie
    ? classificacaoSerie(d.content_ratings)
    : classificacaoFilme(d.release_dates)
  m.provedores = provedoresDaRegiao(d['watch/providers'])
  m.ficha = fichaTecnica(d, ehSerie)
  const castSerie = ehSerie
    ? (d.aggregate_credits?.cast || d.credits?.cast || [])
    : (d.credits?.cast || [])
  const pessoaElenco = (p) => ({
    id: p.id,
    nome: p.name,
    personagem: personagemPtBr(p.character || p.roles?.[0]?.character || null),
    foto: p.profile_path ?? null,
    episodios: ehSerie
      ? Number(p.total_episode_count || p.episode_count || p.roles?.reduce((total, role) => total + Number(role.episode_count || 0), 0) || 0)
      : null,
  })
  m.elenco = castSerie.slice(0, 10).map(pessoaElenco)
  // resto do elenco: já vem na mesma resposta; a tela só renderiza quando pedem
  m.elencoSecundario = castSerie.slice(10, 200).map(pessoaElenco)
  const crew = d.credits?.crew || []
  const crewSerie = ehSerie ? (d.aggregate_credits?.crew || crew) : crew
  const nomesUnicos = (lista) => [...new Map(
    lista
      .filter((p) => p?.id && p?.name)
      .map((p) => [p.id, p.name]),
  ).values()]

  // Filmes: diretor(es). Séries: mantemos os criadores em `direcao`
  // para preservar o comportamento existente da aba Elenco.
  const pessoasDirecao = ehSerie
    ? (d.created_by || []).filter((p) => p?.id && p?.name).map((p) => ({ id: p.id, nome: p.name }))
    : [...new Map(
        crew
          .filter((p) => p?.id && p?.name && p.job === 'Director')
          .map((p) => [p.id, { id: p.id, nome: p.name }]),
      ).values()]
  m.direcaoPessoas = pessoasDirecao
  m.direcao = pessoasDirecao.map((p) => p.nome)
  m.criacao = ehSerie ? nomesUnicos(d.created_by || []) : []
  const trabalhosPorPessoa = (lista, jobs) => {
    const pessoas = []
    for (const pessoa of lista) {
      const jobsDaPessoa = ehSerie ? (pessoa.jobs || []).map((j) => j.job) : [pessoa.job]
      if (!jobsDaPessoa.some((job) => jobs.includes(job))) continue
      if (!pessoa?.id || !pessoa?.name) continue
      pessoas.push(pessoa)
    }
    return [...new Map(
      pessoas
        .sort((a, b) => Number(b.total_episode_count || 0) - Number(a.total_episode_count || 0))
        .map((p) => [p.id, p.name]),
    ).values()]
  }

  // Direção mostrada em "Sobre o título": diretores dos episódios (séries) ou do filme
  m.direcaoSerie = ehSerie
    ? trabalhosPorPessoa(crewSerie, ['Director', 'Series Director', 'Additional Director'])
    : m.direcao
  // nome -> id do TMDB de quem dirigiu (filme ou episódios), para o nome virar link da tela de direção
  m.idsDirecao = Object.fromEntries(
    (ehSerie ? crewSerie : crew)
      // filmes têm `job`; o crédito agregado de séries tem `jobs: [{ job }]`
      .filter((p) => p?.id && p?.name && [p.job, ...(p.jobs || []).map((j) => j.job)]
        .some((job) => ['Director', 'Series Director', 'Additional Director'].includes(job)))
      .map((p) => [p.name, p.id]),
  )
  m.roteiro = ehSerie
    ? trabalhosPorPessoa(crewSerie, [
        'Writer',
        'Screenplay',
        'Teleplay',
        'Story',
        'Story by',
        'Original Story',
        'Adaptation',
        'Creator',
      ])
    : nomesUnicos(
        crew.filter((p) => [
          'Writer',
          'Screenplay',
          'Story',
          'Original Story',
          'Adaptation',
          'Novel',
          'Author',
        ].includes(p.job)),
      )
  /*
   * As notas do OMDb NÃO são esperadas aqui.
   *
   * Esperar era o que fazia a página inteira ficar em branco até a função `notasOmdb`
   * responder — e, fria, ela leva segundos. Medido num cenário com a função em 3s: o título
   * do filme só aparecia depois de 4,3s, com a tela vazia o tempo todo.
   *
   * Mas o pedido SAI daqui, sem await: assim ele corre junto com o desenho da tela em vez de
   * começar depois dela. Quem mostra as notas (views/DetalhesView.vue) chama
   * `notasDoTitulo()` logo em seguida e cai no mesmo pedido, que já está a caminho.
   */
  if (comNotas && m.imdb) notasDoTitulo(m.imdb).catch(() => null)
  return m
}

/*
 * As notas externas já no formato da tela. Chamar duas vezes o mesmo título não custa duas
 * vezes: a promessa fica guardada (notasExternas), e o aparelho guarda a resposta por 7 dias.
 */
export async function notasDoTitulo(imdbId) {
  const notas = await notasExternas(imdbId)
  return {
    notaImdb: notas?.imdb || null,
    votosImdb: notas?.votosImdb || null,
    rottenTomatoes: notas?.rottenTomatoes ?? null,
    metacritic: notas?.metacritic ?? null,
    premios: premiosPtBr(notas?.premios),
  }
}

/* Classificação indicativa: Brasil primeiro, Estados Unidos como reserva */
/*
 * Ficha técnica (tudo dos detalhes já buscados, sem consulta extra).
 * Lista de { rotulo, valor } só com o que existe, na ordem de exibição.
 */
const nomesRegiao = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames([idiomaAtual()], { type: 'region' }) : null
const nomesIdioma = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames([idiomaAtual()], { type: 'language' }) : null
const pais = (iso) => { try { return nomesRegiao?.of(iso) || iso } catch { return iso } }
const idioma = (iso) => {
  try {
    const nome = nomesIdioma?.of(iso) || iso
    return nome.charAt(0).toUpperCase() + nome.slice(1)
  } catch { return iso }
}
const dataBr = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : null)
const dinheiro = (v) => (v > 0 ? `US$ ${v >= 1e6 ? `${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} milhões` : v.toLocaleString('pt-BR')}` : null)
const STATUS_SERIE = {
  'Returning Series': 'Renovada / em exibição', Ended: 'Encerrada', Canceled: 'Cancelada',
  'In Production': 'Em produção', Planned: 'Planejada', Pilot: 'Piloto',
}
const TIPO_SERIE = { Miniseries: 'Minissérie', Documentary: 'Documentário', Reality: 'Reality show', 'Talk Show': 'Talk show', News: 'Jornalístico', Scripted: null, Video: null }

function estreiaNoBrasil(releaseDates) {
  const br = (releaseDates?.results || []).find((r) => r.iso_3166_1 === paisAtual())
  const datas = (br?.release_dates || [])
    .filter((x) => [2, 3, 4].includes(x.type) && x.release_date) // cinema (limitado/amplo) ou digital
    .sort((a, b) => a.release_date.localeCompare(b.release_date))
  return datas[0]?.release_date || null
}

function fichaTecnica(d, ehSerie) {
  const itens = []
  const add = (rotulo, valor) => { if (valor) itens.push({ rotulo, valor }) }
  const juntar = (lista, max = 4) => (lista?.length ? lista.slice(0, max).join(', ') : null)
  if (ehSerie) {
    add('Emissora', juntar((d.networks || []).map((n) => n.name), 3))
    add('Criação', juntar((d.created_by || []).map((p) => p.name), 3))
    add('Situação', STATUS_SERIE[d.status] || null)
    add('Formato', TIPO_SERIE[d.type] || null)
    add('Estreia', dataBr(d.first_air_date))
    if (d.status === 'Ended' || d.status === 'Canceled') add('Último episódio', dataBr(d.last_air_date))
    add('País de origem', juntar((d.origin_country || []).map(pais), 3))
  } else {
    const br = estreiaNoBrasil(d.release_dates)
    add('Estreia no Brasil', dataBr(br))
    if (!br || br.slice(0, 10) !== d.release_date) add('Estreia mundial', dataBr(d.release_date))
    add('País de origem', juntar((d.production_countries || []).map((c) => pais(c.iso_3166_1)), 3))
  }
  add('Idioma original', d.original_language ? idioma(d.original_language) : null)
  add('Produção', juntar((d.production_companies || []).map((c) => c.name), 4))
  if (!ehSerie) {
    add('Orçamento', dinheiro(d.budget))
    add('Bilheteria', dinheiro(d.revenue))
  }
  return itens
}

export function classificacaoFilme(releaseDates) {
  const resultados = releaseDates?.results || []
  for (const pais of [paisAtual(), 'US']) {
    const bloco = resultados.find((x) => x.iso_3166_1 === pais)
    const rd = bloco?.release_dates?.find((x) => x.certification)
    if (rd) return { codigo: rd.certification, descritores: rd.descriptors || [], pais }
  }
  return null
}
export function classificacaoSerie(contentRatings) {
  const resultados = contentRatings?.results || []
  for (const pais of [paisAtual(), 'US']) {
    const r = resultados.find((x) => x.iso_3166_1 === pais && x.rating)
    if (r) return { codigo: r.rating, descritores: r.descriptors || [], pais }
  }
  return null
}

/* Onde assistir no Brasil, já separado por tipo de acesso */
/* os provedores da região escolhida (utils/regiao.js); era fixo no Brasil */
export function provedoresDaRegiao(watchProviders) {
  const br = watchProviders?.results?.[paisAtual()]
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

/*
 * Outros títulos que o filme/série teve no Brasil (lançamento em VHS, relançamento,
 * título de TV…). Filmes vêm em `titles`, séries em `results`. Tira os que só
 * repetem o título atual ou o original (ignorando acentos e maiúsculas).
 */
export function titulosAlternativosBr(dados, jaMostrados = []) {
  const comparar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const vistos = new Set(jaMostrados.filter(Boolean).map(comparar))
  const lista = []
  for (const t of dados?.titles || dados?.results || []) {
    if (t?.iso_3166_1 !== paisAtual() || !t.title) continue
    const chave = comparar(t.title)
    if (!chave || vistos.has(chave)) continue
    vistos.add(chave)
    lista.push(String(t.title).trim())
  }
  return lista.slice(0, 6)
}

/*
 * Trailers do título, um por versão: dublado, legendado, em português (sem dizer
 * qual) e original. Só YouTube; prefere trailer oficial ao teaser, e o mais novo.
 */
const ROTULOS_TRAILER = { dublado: 'Dublado', legendado: 'Legendado', portugues: 'Português', original: 'Original' }

export function trailersDe(videos = []) {
  const versaoDe = (v) => {
    const nome = String(v.name || '')
    if (v.iso_639_1 === 'pt') {
      if (/dublad/i.test(nome)) return 'dublado'
      if (/legendad/i.test(nome)) return 'legendado'
      return 'portugues'
    }
    return v.iso_639_1 === 'en' || !v.iso_639_1 ? 'original' : null
  }
  const pontos = (v) => (v.type === 'Trailer' ? 2 : 0) + (v.official ? 1 : 0)
  const melhor = new Map()
  for (const v of videos || []) {
    if (v?.site !== 'YouTube' || !v.key || !['Trailer', 'Teaser'].includes(v.type)) continue
    const versao = versaoDe(v)
    if (!versao) continue
    const atual = melhor.get(versao)
    const maisNovo = String(v.published_at || '') > String(atual?.published_at || '')
    if (!atual || pontos(v) > pontos(atual) || (pontos(v) === pontos(atual) && maisNovo)) melhor.set(versao, v)
  }
  return Object.keys(ROTULOS_TRAILER)
    .filter((versao) => melhor.has(versao))
    .map((versao) => ({
      versao,
      rotulo: ROTULOS_TRAILER[versao],
      chave: melhor.get(versao).key,
      nome: melhor.get(versao).name || 'Trailer',
    }))
}

/*
 * Notas externas pelo OMDb (IMDb, Rotten Tomatoes, Metacritic, prêmios), via a
 * Cloud Function notasOmdb — a chave fica no servidor, e lá há cache de 7 dias por título.
 *
 * O cache aqui era só de memória: recarregar a página, ou voltar ao app no dia seguinte,
 * chamava a função de novo para o MESMO título. Cada chamada é uma invocação paga, e ela
 * ainda segura a tela (o `await` em detalhes()), então o preço vinha em dinheiro e em espera.
 *
 * Agora o aparelho guarda a resposta pelos mesmos 7 dias do servidor (utils/cacheNotas.js).
 */
const notasCache = new Map()
async function notasExternas(imdbId) {
  if (!imdbId) return null
  if (!notasCache.has(imdbId)) {
    const guardada = lerNota(imdbId)
    if (guardada) {
      notasCache.set(imdbId, Promise.resolve(guardada))
      return notasCache.get(imdbId)
    }
    notasCache.set(imdbId, chamarFuncaoFirebase('notasOmdb', { imdbId })
      .then((notas) => {
        guardarNota(imdbId, notas)
        return notas
      })
      .catch(() => {
        notasCache.delete(imdbId) // falhou: tenta de novo na próxima vez
        return null
      }))
  }
  return notasCache.get(imdbId)
}

/*
 * Data de estreia de um filme (no Brasil, se houver; senão a mundial), para "Suas estreias".
 * Consulta leve (só o filme e as datas), em cache como as outras.
 */
export async function estreiaDoFilme(id) {
  const d = await tmdb(`movie/${id}`, { append_to_response: 'release_dates' })
  return {
    data: (estreiaNoBrasil(d.release_dates)?.slice(0, 10) || d.release_date) || null,
    fundo: d.backdrop_path || null,
    poster: d.poster_path || null,
    titulo: d.title || null,
  }
}
