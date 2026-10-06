/*
  Toda comunicação com o TMDB (e o OMDb) fica aqui.
  As telas nunca recebem os dados crus da API: tudo passa por normalizar(),
  que devolve o MESMO formato para filmes e séries.
*/
import { TIPOS, chaveDe } from '@/utils/midia'
import { personagemPtBr } from '@/utils/personagem'
import { premiosPtBr } from '@/utils/premios'
import { chamarFuncaoFirebase } from '@/services/firebase'

const TMDB_KEY = import.meta.env.VITE_TMDB_KEY
const BASE = 'https://api.themoviedb.org/3'

const TAMANHOS = {
  p: 'https://image.tmdb.org/t/p/w92',   // avatares, logos e miniaturas
  s: 'https://image.tmdb.org/t/p/w154',  // imagens pequenas
  m: 'https://image.tmdb.org/t/p/w185',  // capas compactas e elenco
  c: 'https://image.tmdb.org/t/p/w342',  // cartões de mídia (4 colunas / 2 no mobile)
  g: 'https://image.tmdb.org/t/p/w500',  // pôsteres de detalhe
  h: 'https://image.tmdb.org/t/p/w1280', // hero/backdrop
}

export const imagem = (caminho, tamanho = 'g') => {
  if (!caminho) return null
  // foto de complemento local: já é um link completo
  if (/^https?:\/\//i.test(caminho)) return caminho
  const base = TAMANHOS[tamanho] || TAMANHOS.g
  return base + caminho
}

// Backdrops ocupam uma área muito maior que os pôsteres. Mantemos uma versão
// específica para evitar enviar um w500 esticado no hero.
export const imagemFundo = (caminho) => imagem(caminho, 'h')

/*
 * srcset: o navegador escolhe a versão do tamanho certo para a tela e a densidade
 * (celular comum baixa menos; tela retina recebe a nítida). Usar com `sizes` no <img>.
 * Fotos de complemento (link completo) não têm versões: devolve null (fica o src).
 */
const BASE_IMAGEM = 'https://image.tmdb.org/t/p/'
const montarSrcset = (caminho, larguras) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : larguras.map((w) => `${BASE_IMAGEM}w${w}${caminho} ${w}w`).join(', '))
export const srcsetPoster = (caminho) => montarSrcset(caminho, [185, 342, 500, 780])
export const srcsetFundo = (caminho) => montarSrcset(caminho, [780, 1280])
// imagens de episódio (stills): o TMDB só tem 185, 300 e o original (~1280–1920 px)
export const srcsetCena = (caminho) => (!caminho || /^https?:\/\//i.test(caminho)
  ? null
  : `${BASE_IMAGEM}w300${caminho} 300w, ${BASE_IMAGEM}original${caminho} 1280w`)

export const temChave = () => Boolean(TMDB_KEY)

/*
  Camada resiliente para toda chamada ao TMDB.
  - timeout para não deixar requests pendurados
  - retry com backoff exponencial para falhas de rede, 429 e 5xx
  - deduplicação de requests simultâneas idênticas
  - Retry-After respeitado quando o TMDB informa o intervalo
*/
const TMDB_TIMEOUT_MS = 12_000
const TMDB_MAX_TENTATIVAS = 3
const TMDB_CONCORRENCIA_MAX = 4

// Cache em duas camadas: memória (mais rápido) + localStorage (sobrevive ao F5).
// A chave inclui URL completa, portanto idioma, parâmetros e endpoint diferentes
// nunca compartilham uma resposta incorretamente.
const TMDB_CACHE_PREFIX = 'mustwatch:tmdb-cache:v1:'
const TMDB_CACHE_MAX_ENTRADAS = 80
// O localStorage tem ~5 MB por site, somando TODAS as chaves (histórico, listas…).
// O cache do TMDB é descartável: fica com no máximo 1,5 MB no total, e nenhuma
// resposta passa de 200 KB (séries com elenco agregado ficam só na memória).
const TMDB_CACHE_MAX_BYTES = 200_000
const TMDB_CACHE_ORCAMENTO_BYTES = 1_500_000
const TMDB_CACHE_PADRAO_MS = 10 * 60 * 1000
const TMDB_CACHE_TTL = {
  detalhes: 30 * 60 * 1000,
  episodio: 30 * 60 * 1000,
  temporada: 30 * 60 * 1000,
  pessoa: 60 * 60 * 1000,
  discover: 10 * 60 * 1000,
  trending: 15 * 60 * 1000,
  busca: 2 * 60 * 1000,
}
const tmdbCacheMemoria = new Map()
const tmdbEmVoo = new Map()
let tmdbAtivos = 0
const tmdbFila = []

function ttlDoCache(caminho) {
  const valor = String(caminho || '').toLowerCase()
  if (/\/(season|seasons)\//.test(valor)) return TMDB_CACHE_TTL.temporada
  if (/\/(episode|episodes)\//.test(valor)) return TMDB_CACHE_TTL.episodio
  if (/^(movie|tv)\/\d+$/.test(valor)) return TMDB_CACHE_TTL.detalhes
  if (valor.startsWith('person/')) return TMDB_CACHE_TTL.pessoa
  if (valor.startsWith('discover/')) return TMDB_CACHE_TTL.discover
  if (valor.startsWith('trending/')) return TMDB_CACHE_TTL.trending
  if (valor.startsWith('search/')) return TMDB_CACHE_TTL.busca
  return TMDB_CACHE_PADRAO_MS
}

function localStorageDisponivel() {
  try {
    return typeof window !== 'undefined' && !!window.localStorage
  } catch {
    return false
  }
}

function cacheMemoriaDefinir(chave, valor, expiraEm) {
  tmdbCacheMemoria.delete(chave)
  tmdbCacheMemoria.set(chave, { valor, expiraEm })

  while (tmdbCacheMemoria.size > TMDB_CACHE_MAX_ENTRADAS) {
    tmdbCacheMemoria.delete(tmdbCacheMemoria.keys().next().value)
  }
}

function cacheMemoriaLer(chave) {
  const entrada = tmdbCacheMemoria.get(chave)
  if (!entrada) return null
  if (entrada.expiraEm <= Date.now()) {
    tmdbCacheMemoria.delete(chave)
    return null
  }
  // LRU simples: uma leitura recente sobe a entrada para o fim.
  tmdbCacheMemoria.delete(chave)
  tmdbCacheMemoria.set(chave, entrada)
  return entrada.valor
}

function cacheLocalLer(chave) {
  if (!localStorageDisponivel()) return null
  try {
    const bruto = localStorage.getItem(TMDB_CACHE_PREFIX + chave)
    if (!bruto) return null
    const entrada = JSON.parse(bruto)
    if (!entrada || entrada.expiraEm <= Date.now()) {
      localStorage.removeItem(TMDB_CACHE_PREFIX + chave)
      return null
    }
    cacheMemoriaDefinir(chave, entrada.valor, entrada.expiraEm)
    return entrada.valor
  } catch {
    return null
  }
}

function cacheLocalSalvar(chave, valor, ttl) {
  if (!localStorageDisponivel()) return
  const expiraEm = Date.now() + ttl
  let bruto
  try {
    bruto = JSON.stringify({ expiraEm, valor })
  } catch {
    return
  }
  if (bruto.length > TMDB_CACHE_MAX_BYTES) return

  try {
    localStorage.setItem(TMDB_CACHE_PREFIX + chave, bruto)
  } catch {
    // sem espaço: o cache do TMDB é o primeiro a sair; tenta mais uma vez
    liberarEspacoCacheTmdb()
    try { localStorage.setItem(TMDB_CACHE_PREFIX + chave, bruto) } catch { return }
  }

  // Mantém o cache dentro do orçamento (quantidade e tamanho total), apagando
  // primeiro o que vence antes. Não toca nos dados de outros recursos do app.
  try {
    const entradas = []
    let total = 0
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key?.startsWith(TMDB_CACHE_PREFIX)) continue
      const texto = localStorage.getItem(key) || ''
      let vence = 0
      try { vence = Number(JSON.parse(texto)?.expiraEm) || 0 } catch { /* entrada corrompida: sai primeiro */ }
      entradas.push({ key, vence, tamanho: texto.length })
      total += texto.length
    }
    entradas.sort((a, b) => a.vence - b.vence)
    while (entradas.length && (entradas.length > TMDB_CACHE_MAX_ENTRADAS || total > TMDB_CACHE_ORCAMENTO_BYTES)) {
      const removida = entradas.shift()
      localStorage.removeItem(removida.key)
      total -= removida.tamanho
    }
  } catch {
    // storage indisponível: o cache em memória continua valendo
  }
}

/*
 * Apaga todo o cache do TMDB guardado no navegador (a memória continua).
 * Usado quando falta espaço para gravar dados da pessoa (histórico, listas…):
 * o cache se refaz sozinho, os dados não. Devolve quantos caracteres liberou.
 */
export function liberarEspacoCacheTmdb() {
  if (!localStorageDisponivel()) return 0
  let liberado = 0
  try {
    const chaves = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key?.startsWith(TMDB_CACHE_PREFIX)) chaves.push(key)
    }
    for (const key of chaves) {
      liberado += (localStorage.getItem(key) || '').length
      localStorage.removeItem(key)
    }
  } catch {
    // nada a fazer
  }
  return liberado
}

/* Esquece tudo o que foi guardado de uma pessoa (para buscar de novo no TMDB) */
export function esquecerPessoaTMDB(pessoaId) {
  const id = Number(pessoaId)
  if (!id) return
  detalhesPessoaCache.delete(id)
  const daPessoa = new RegExp(`/person/${id}(?:[/?]|$)`)
  for (const chave of [...tmdbCacheMemoria.keys()]) {
    if (daPessoa.test(chave)) tmdbCacheMemoria.delete(chave)
  }
  if (!localStorageDisponivel()) return
  try {
    const remover = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key?.startsWith(TMDB_CACHE_PREFIX) && daPessoa.test(key)) remover.push(key)
    }
    remover.forEach((key) => localStorage.removeItem(key))
  } catch {
    /* ignora indisponibilidade do storage */
  }
}

/*
 * Esquece o que foi guardado de alguns títulos ("filme:603", "serie:1399"):
 * elenco, episódios e convidados voltam a ser buscados no TMDB.
 * Usado depois de corrigir uma pessoa, para a foto nova aparecer nos cartões do elenco.
 */
export function esquecerObrasTMDB(chaves = []) {
  const alvos = [...new Set(chaves)]
    .map((c) => String(c).split(':'))
    .filter(([tipo, id]) => TIPOS[tipo] && Number(id))
    .map(([tipo, id]) => new RegExp(`/${TIPOS[tipo]}/${Number(id)}(?:[/?]|$)`))
  if (!alvos.length) return
  const daObra = (chave) => alvos.some((re) => re.test(chave))
  for (const chave of [...tmdbCacheMemoria.keys()]) {
    if (daObra(chave)) tmdbCacheMemoria.delete(chave)
  }
  // caches de episódios/temporadas das séries (pequenos: zera tudo)
  temporadasCache.clear()
  detalhesEpisodioCache.clear()
  if (!localStorageDisponivel()) return
  try {
    const remover = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key?.startsWith(TMDB_CACHE_PREFIX) && daObra(key)) remover.push(key)
    }
    remover.forEach((key) => localStorage.removeItem(key))
  } catch {
    /* ignora indisponibilidade do storage */
  }
}

export function limparCacheTMDB() {
  tmdbCacheMemoria.clear()
  if (!localStorageDisponivel()) return
  try {
    const remover = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key?.startsWith(TMDB_CACHE_PREFIX)) remover.push(key)
    }
    remover.forEach((key) => localStorage.removeItem(key))
  } catch {
    /* ignora indisponibilidade do storage */
  }
}

const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function comLimiteDeConcorrencia(fn) {
  if (tmdbAtivos >= TMDB_CONCORRENCIA_MAX) {
    await new Promise((resolve) => tmdbFila.push(resolve))
  }
  tmdbAtivos += 1
  try {
    return await fn()
  } finally {
    tmdbAtivos -= 1
    const proximo = tmdbFila.shift()
    if (proximo) proximo()
  }
}

function erroDeRede(err) {
  if (err?.name === 'AbortError') return true
  if (err instanceof TypeError) return true
  return /network|fetch|reset|econn|socket|timed out|timeout/i.test(String(err?.message || ''))
}

function deveTentarNovamente(status) {
  return status === 408 || status === 425 || status === 429 || status >= 500
}

async function esperarRetry(resposta, tentativa) {
  const header = resposta?.headers?.get('Retry-After')
  const retryAfterSegundos = Number(header)
  if (Number.isFinite(retryAfterSegundos) && retryAfterSegundos >= 0) {
    await dormir(Math.min(retryAfterSegundos * 1000, 8_000))
    return
  }

  const base = 500 * 2 ** (tentativa - 1)
  const jitter = Math.floor(Math.random() * 250)
  await dormir(Math.min(base + jitter, 4_000))
}

function erroHttp(status, url) {
  const err = new Error(`TMDB ${status}`)
  err.status = status
  err.url = url
  return err
}

/* Chamada genérica — parâmetros vazios são ignorados */
export async function tmdb(caminho, params = {}, idioma = 'pt-BR') {
  if (!TMDB_KEY) throw new Error('TMDB sem chave configurada')

  const url = new URL(`${BASE}/${caminho}`)
  url.searchParams.set('api_key', TMDB_KEY)
  if (idioma) url.searchParams.set('language', idioma)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  }

  const chave = url.toString()
  const chaveCacheUrl = new URL(chave)
  chaveCacheUrl.searchParams.delete('api_key')
  const chaveCache = chaveCacheUrl.toString()
  const ttl = ttlDoCache(caminho)

  const cacheMemoria = cacheMemoriaLer(chaveCache)
  if (cacheMemoria !== null) return cacheMemoria

  const cacheLocal = cacheLocalLer(chaveCache)
  if (cacheLocal !== null) return cacheLocal

  // Deduplicação de chamadas simultâneas: depois de consultar as duas camadas
  // de cache, compartilhamos a mesma Promise entre todos os consumidores.
  const existente = tmdbEmVoo.get(chave)
  if (existente) return existente

  const tarefa = comLimiteDeConcorrencia(async () => {
    let ultimoErro = null

    for (let tentativa = 1; tentativa <= TMDB_MAX_TENTATIVAS; tentativa += 1) {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), TMDB_TIMEOUT_MS)

      try {
        const resposta = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })

        if (resposta.ok) {
          const dados = await resposta.json()
          const expiraEm = Date.now() + ttl
          cacheMemoriaDefinir(chaveCache, dados, expiraEm)
          cacheLocalSalvar(chaveCache, dados, ttl)
          return dados
        }

        ultimoErro = erroHttp(resposta.status, chave)
        if (!deveTentarNovamente(resposta.status) || tentativa === TMDB_MAX_TENTATIVAS) {
          throw ultimoErro
        }

        await esperarRetry(resposta, tentativa)
      } catch (err) {
        ultimoErro = err

        // Erros HTTP transitórios (429/5xx etc.) já foram tratados acima.
        if (err?.status && deveTentarNovamente(err.status)) {
          if (tentativa === TMDB_MAX_TENTATIVAS) throw err
          await esperarRetry(null, tentativa)
          continue
        }

        const repetivel = erroDeRede(err)
        if (!repetivel || tentativa === TMDB_MAX_TENTATIVAS) {
          const mensagem = repetivel
            ? `TMDB indisponível após ${TMDB_MAX_TENTATIVAS} tentativas`
            : err?.message || 'Erro ao consultar TMDB'
          const finalErr = new Error(mensagem)
          finalErr.cause = err
          finalErr.status = err?.status
          finalErr.url = chave
          throw finalErr
        }

        await esperarRetry(null, tentativa)
      } finally {
        clearTimeout(timeoutId)
      }
    }

    throw ultimoErro || new Error('Erro ao consultar TMDB')
  })

  tmdbEmVoo.set(chave, tarefa)
  try {
    return await tarefa
  } finally {
    tmdbEmVoo.delete(chave)
  }
}

/* ═══ FORMATO ÚNICO ═══ */
/*
  Recebe um item do TMDB (filme ou série) e devolve:
  { chave, tipo, id, titulo, tituloOriginal, ano, poster, fundo, nota, votos,
    popularidade, sinopse, generos, generoIds }
  tipoForcado ('filme' | 'serie') é usado quando a resposta não traz media_type.
*/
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
  }
}

/* Pôster primeiro, sem pôster por último (mantém a ordem original dentro de cada grupo) */
const comPosterPrimeiro = (l) => [...l.filter((m) => m.poster), ...l.filter((m) => !m.poster)]

/* ═══ DETALHES COMPLETOS ═══ */
/*
  Uma única chamada ao TMDB traz tudo (append_to_response):
  elenco, classificação indicativa, onde assistir e, para séries, o id do IMDb.
*/
/* Episódio "resumido" (próximo a estrear ou último que saiu) */
function episodioResumo(e) {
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
    .filter((b) => b.file_path && b.file_path !== fundo && b.width >= 1280 && Math.abs(b.aspect_ratio - 1.778) < 0.05)
    .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0))
    .slice(0, 7)
    .map((b) => b.file_path)
  return [fundo, ...outras].filter(Boolean)
}

export async function detalhes(tipo, id, { comNotas = true } = {}) {
  const ehSerie = tipo === 'serie'
  const extras = ehSerie
    ? 'credits,aggregate_credits,content_ratings,watch/providers,external_ids,videos,alternative_titles,images'
    : 'credits,release_dates,watch/providers,videos,alternative_titles,images'
  // videos: sem include_video_language viriam só os de pt-BR; pedimos também os
  // do idioma original (en) e os sem idioma, na mesma requisição.
  // images: só as sem idioma (cenas sem texto), para a galeria do topo no celular
  const d = await tmdb(`${TIPOS[tipo]}/${id}`, { append_to_response: extras, include_video_language: 'pt,en,null', include_image_language: 'null' })
  const m = normalizar(d, tipo)
  m.trailers = trailersDe(d.videos?.results)
  m.cenas = cenasDe(d.images?.backdrops, m.fundo)
  m.titulosAlternativos = titulosAlternativosBr(d.alternative_titles, [m.titulo, m.tituloOriginal])

  // sem sinopse em português: tenta em inglês
  if (!m.sinopse) {
    try {
      const en = await tmdb(`${TIPOS[tipo]}/${id}`, {}, 'en-US')
      m.sinopse = en.overview || ''
    } catch {
      /* segue sem sinopse */
    }
  }

  m.duracao = ehSerie ? (d.episode_run_time?.[0] ?? null) : (d.runtime ?? null)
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
  m.provedores = provedoresBR(d['watch/providers'])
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
  if (comNotas) {
    const notas = await notasExternas(m.imdb)
    m.notaImdb = notas?.imdb || null
    m.votosImdb = notas?.votosImdb || null
    m.rottenTomatoes = notas?.rottenTomatoes ?? null
    m.metacritic = notas?.metacritic ?? null
    m.premios = premiosPtBr(notas?.premios)
  }
  return m
}

/* Classificação indicativa: Brasil primeiro, Estados Unidos como reserva */
/*
 * Ficha técnica (tudo dos detalhes já buscados, sem consulta extra).
 * Lista de { rotulo, valor } só com o que existe, na ordem de exibição.
 */
const nomesRegiao = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['pt-BR'], { type: 'region' }) : null
const nomesIdioma = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['pt-BR'], { type: 'language' }) : null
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
  const br = (releaseDates?.results || []).find((r) => r.iso_3166_1 === 'BR')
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

function classificacaoFilme(releaseDates) {
  const resultados = releaseDates?.results || []
  for (const pais of ['BR', 'US']) {
    const bloco = resultados.find((x) => x.iso_3166_1 === pais)
    const rd = bloco?.release_dates?.find((x) => x.certification)
    if (rd) return { codigo: rd.certification, descritores: rd.descriptors || [], pais }
  }
  return null
}
function classificacaoSerie(contentRatings) {
  const resultados = contentRatings?.results || []
  for (const pais of ['BR', 'US']) {
    const r = resultados.find((x) => x.iso_3166_1 === pais && x.rating)
    if (r) return { codigo: r.rating, descritores: r.descriptors || [], pais }
  }
  return null
}

/* Onde assistir no Brasil, já separado por tipo de acesso */
function provedoresBR(watchProviders) {
  const br = watchProviders?.results?.BR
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
    if (t?.iso_3166_1 !== 'BR' || !t.title) continue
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
 * Cloud Function notasOmdb — a chave fica no servidor, e lá há cache de 7 dias
 * por título. Aqui, cache da sessão: reabrir o título não pergunta de novo.
 */
const notasCache = new Map()
async function notasExternas(imdbId) {
  if (!imdbId) return null
  if (!notasCache.has(imdbId)) {
    notasCache.set(imdbId, chamarFuncaoFirebase('notasOmdb', { imdbId }).catch(() => {
      notasCache.delete(imdbId) // falhou: tenta de novo na próxima vez
      return null
    }))
  }
  return notasCache.get(imdbId)
}

/* ═══ LISTAGENS ═══ */

/*
  Discover (usado pela Sessão do dia).
  Atenção: filmes e séries usam nomes de filtro diferentes no TMDB,
  ex.: primary_release_date.gte (filme) × first_air_date.gte (série).
*/
const temporadasCache = new Map()

/* Resumo leve para a área "Continuar assistindo": não busca elenco, provedores ou OMDb. */
const seriesResumoCache = new Map()

export async function resumoSerie(id) {
  const chave = Number(id)
  if (seriesResumoCache.has(chave)) return seriesResumoCache.get(chave)

  const d = await tmdb(`tv/${chave}`)
  const resumo = {
    id: chave,
    name: d.name || d.original_name || `Série ${chave}`,
    poster_path: d.poster_path || null,
    backdrop_path: d.backdrop_path || null,
    ano: d.first_air_date ? d.first_air_date.slice(0, 4) : null,
    status: d.status || null,
    proximoEpisodio: episodioResumo(d.next_episode_to_air),
    seasons: (d.seasons || []).map((s) => ({
      season_number: Number(s.season_number),
      episode_count: Number(s.episode_count || 0),
      air_date: s.air_date || null,
    })),
  }
  seriesResumoCache.set(chave, resumo)
  return resumo
}


/* Episódios de uma temporada de série — carregados sob demanda para não pesar a página. */
/*
 * Elenco de uma temporada (quem aparece nela), ordenado por número de episódios.
 * [{ id, nome, personagem, foto, episodios }] — em cache por série/temporada.
 */
const elencoTemporadaCache = new Map()
export async function elencoDaTemporada(serieId, numero) {
  const chave = `${serieId}:${numero}`
  if (elencoTemporadaCache.has(chave)) return elencoTemporadaCache.get(chave)
  const d = await tmdb(`tv/${serieId}/season/${numero}/aggregate_credits`)
  const elenco = (d.cast || []).map((p) => ({
    id: p.id,
    nome: p.name,
    personagem: personagemPtBr(p.roles?.[0]?.character || p.character || null),
    foto: p.profile_path ?? null,
    episodios: Number(p.total_episode_count || p.roles?.reduce((t, r) => t + Number(r.episode_count || 0), 0) || 0),
  }))
  elencoTemporadaCache.set(chave, elenco)
  return elenco
}

export async function episodiosDaTemporada(id, numero) {
  const chave = `${id}:${numero}`
  if (temporadasCache.has(chave)) return temporadasCache.get(chave)

  const d = await tmdb(`tv/${id}/season/${numero}`)
  const episodios = (d.episodes || []).map((e) => ({
    id: e.id,
    numero: e.episode_number,
    temporada: e.season_number,
    nome: e.name || `Episódio ${e.episode_number}`,
    sinopse: e.overview || '',
    data: e.air_date || null,
    imagem: e.still_path || null,
    nota: e.vote_average ? Number(e.vote_average.toFixed(1)) : null,
    duracao: e.runtime ?? null,
  }))

  temporadasCache.set(chave, episodios)
  return episodios
}

/* Detalhes completos de um episódio — carregados somente quando o usuário abre o episódio. */
const detalhesEpisodioCache = new Map()


/*
  Participação de uma pessoa numa série, em duas etapas (para carregar por aba):

  1) temporadasDaPessoaNaSerie: uma consulta leve por temporada (créditos
     agregados) diz em quais temporadas a pessoa aparece e em quantos episódios.
  2) episodiosDaPessoaNaTemporada: lista os episódios de UMA temporada.
     - Elenco fixo (está em todos os episódios): sai direto, sem mais consultas.
     - Senão, confere os créditos de cada episódio — elenco (cast) E convidados
       (guest_stars); antes só olhava o cast e os convidados sumiam.
*/
const temporadasPessoaCache = new Map()
const episodiosPessoaTemporadaCache = new Map()

const numerosDeTemporada = (temporadas) => [
  ...new Set(
    (temporadas || [])
      .map((t) => Number(typeof t === 'object' ? (t.numero ?? t.season_number) : t))
      .filter((n) => Number.isFinite(n) && n >= 0),
  ),
]

export async function temporadasDaPessoaNaSerie(serieId, temporadas, pessoaId) {
  const sId = Number(serieId)
  const pId = Number(pessoaId)
  const numeros = numerosDeTemporada(temporadas)
  if (!Number.isFinite(sId) || !Number.isFinite(pId) || !numeros.length) return []

  const chave = `${sId}:p${pId}:${numeros.join(',')}`
  if (temporadasPessoaCache.has(chave)) return temporadasPessoaCache.get(chave)

  const resultado = (
    await Promise.all(
      numeros.map(async (temporada) => {
        try {
          const agregado = await tmdb(`tv/${sId}/season/${temporada}/aggregate_credits`)
          const pessoa = (agregado.cast || []).find((p) => Number(p.id) === pId)
          if (!pessoa) return null // não aparece nesta temporada
          return {
            temporada,
            total: Number(pessoa.total_episode_count || 0) || null,
            papeis: (pessoa.roles || []).map((r) => personagemPtBr(r.character)).filter(Boolean),
          }
        } catch {
          // não deu para saber: mantém a aba e confere ao abrir
          return { temporada, total: null, papeis: [] }
        }
      }),
    )
  )
    .filter(Boolean)
    .sort((a, b) => a.temporada - b.temporada)

  temporadasPessoaCache.set(chave, resultado)
  return resultado
}

export async function episodiosDaPessoaNaTemporada(serieId, temporada, pessoaId, info = {}) {
  const sId = Number(serieId)
  const pId = Number(pessoaId)
  const t = Number(temporada)
  const chave = `${sId}:p${pId}:t${t}`
  if (episodiosPessoaTemporadaCache.has(chave)) return episodiosPessoaTemporadaCache.get(chave)

  const episodios = await episodiosDaTemporada(sId, t)
  const papeis = info.papeis || []
  const item = (ep, personagem) => ({
    temporada: t,
    episodio: ep.numero,
    nome: ep.nome,
    data: ep.data || null,
    personagem: personagem || papeis.join(' / ') || null,
  })

  let resultado
  if (info.total && info.total >= episodios.length) {
    resultado = episodios.map((ep) => item(ep)) // elenco fixo da temporada
  } else {
    const encontrados = await Promise.all(
      episodios.map(async (ep) => {
        try {
          const d = await tmdb(`tv/${sId}/season/${t}/episode/${ep.numero}/credits`)
          const pessoa = [...(d.cast || []), ...(d.guest_stars || [])].find((p) => Number(p.id) === pId)
          return pessoa ? item(ep, personagemPtBr(pessoa.character)) : null
        } catch {
          return null
        }
      }),
    )
    resultado = encontrados.filter(Boolean)
  }

  episodiosPessoaTemporadaCache.set(chave, resultado)
  return resultado
}

/* Tudo de uma vez (usado pela aba Elenco da página da série) */
export async function episodiosDaPessoaNaSerie(serieId, temporadas, pessoaId) {
  const lista = await temporadasDaPessoaNaSerie(serieId, temporadas, pessoaId)
  const porTemporada = await Promise.all(
    lista.map((info) => episodiosDaPessoaNaTemporada(serieId, info.temporada, pessoaId, info)),
  )
  return porTemporada.flat()
}

export async function detalhesEpisodio(serieId, temporada, episodio) {
  const sId = Number(serieId)
  const temp = Number(temporada)
  const ep = Number(episodio)
  if (!Number.isFinite(sId) || !Number.isFinite(temp) || !Number.isFinite(ep)) {
    throw new Error('Episódio inválido')
  }

  const chave = `${sId}:s${temp}e${ep}`
  if (detalhesEpisodioCache.has(chave)) return detalhesEpisodioCache.get(chave)

  const d = await tmdb(`tv/${sId}/season/${temp}/episode/${ep}`, {
    append_to_response: 'credits,external_ids,images', // images: galeria do topo no celular
  })

  let sinopse = d.overview || ''
  if (!sinopse) {
    try {
      const en = await tmdb(`tv/${sId}/season/${temp}/episode/${ep}`, {}, 'en-US')
      sinopse = en.overview || ''
    } catch {
      /* segue sem sinopse */
    }
  }

  /*
   * O TMDB separa o elenco de um episódio em `cast` e `guest_stars`.
   * Antes usávamos somente `cast`, o que fazia episódios de séries parecerem
   * ter pouquíssimas pessoas. Mantemos as categorias separadas para a UI,
   * sem fazer uma segunda chamada à API.
   *
   * O endpoint de créditos do episódio não expõe uma categoria formal
   * chamada "extras". Por isso, não inventamos uma classificação: a aba
   * Extras só será exibida quando o TMDB fornecer esse grupo no futuro.
   */
  const normalizarPessoaElenco = (p, ordemPadrao = 9999) => ({
    id: p.id,
    nome: p.name,
    personagem: personagemPtBr(p.character || p.roles?.[0]?.character || null),
    foto: p.profile_path || null,
    ordem: Number.isFinite(Number(p.order)) ? Number(p.order) : ordemPadrao,
  })

  const normalizarGrupoElenco = (lista) => {
    const vistas = new Set()
    return (lista || [])
      .filter((p) => p?.id && p?.name)
      .map((p) => normalizarPessoaElenco(p))
      .filter((p) => !vistas.has(p.id) && vistas.add(p.id))
      .sort((a, b) => a.ordem - b.ordem)
      .map(({ ordem, ...p }) => p)
  }

  const elencoPrincipal = normalizarGrupoElenco(d.credits?.cast || [])
  const convidados = normalizarGrupoElenco(d.credits?.guest_stars || [])

  // O TMDB não fornece "extras" como grupo separado nesse endpoint.
  const extras = []

  // Mantém `elenco` para compatibilidade com qualquer consumidor antigo.
  const elenco = [...elencoPrincipal, ...convidados, ...extras]
    .filter((p, index, lista) => lista.findIndex((x) => x.id === p.id) === index)

  const creditos = (d.credits?.crew || [])
    .filter((p) => p?.id && p?.name)
    .map((p) => ({
      id: p.id,
      nome: p.name,
      trabalho: p.job || p.department || '',
    }))

  const direcaoVistas = new Set()
  const direcao = creditos
    .filter((p) => /director/i.test(p.trabalho))
    .filter((p) => !direcaoVistas.has(p.id) && direcaoVistas.add(p.id))
    .map((p) => ({ id: p.id, nome: p.nome }))

  const roteiroVistas = new Set()
  const roteiristas = creditos
    .filter((p) => /writer|screenplay|story|teleplay/i.test(p.trabalho))
    .filter((p) => !roteiroVistas.has(p.id) && roteiroVistas.add(p.id))
    .map((p) => ({ id: p.id, nome: p.nome, trabalho: p.trabalho }))

  const resultado = {
    // galeria do topo (celular): a imagem principal e as outras do episódio, as mais votadas
    cenas: [d.still_path, ...(d.images?.stills || []).filter((x) => x.file_path && x.file_path !== d.still_path).sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0)).slice(0, 7).map((x) => x.file_path)].filter(Boolean),
    id: d.id,
    serieId: sId,
    temporada: temp,
    episodio: ep,
    nome: d.name || `Episódio ${ep}`,
    sinopse,
    data: d.air_date || null,
    duracao: d.runtime ?? null,
    nota: d.vote_average ? Number(d.vote_average.toFixed(1)) : null,
    imagem: d.still_path || null,
    imdb: d.external_ids?.imdb_id || null,
    elenco,
    elencoPrincipal,
    convidados,
    extras,
    direcao,
    roteiristas,
  }

  detalhesEpisodioCache.set(chave, resultado)
  return resultado
}

export async function descobrir(tipo, params = {}) {
  const d = await tmdb(`discover/${TIPOS[tipo]}`, { include_adult: false, ...params })
  return {
    midias: (d.results || []).map((x) => normalizar(x, tipo)),
    totalPaginas: d.total_pages || 1,
  }
}

/*
 * Novidades de um dia (página Descobrir). O TMDB não registra quando um título
 * entra num catálogo; usamos o que ele tem e que fica próximo disso:
 *   filmes: lançamento DIGITAL no Brasil naquele dia
 *   séries: episódio exibido naquele dia, de série disponível em streaming no Brasil
 * `data` no formato AAAA-MM-DD. Até duas consultas por dia (ficam no cache do TMDB).
 * `provedores`: ids dos streamings escolhidos ("Meus streamings"); vazio = todos.
 * `onde`:
 *   'tudo' filmes digitais no Brasil + séries
 *   'vod'  filmes com lançamento digital em QUALQUER país naquele dia (sem região);
 *          quem decide se entra é estar em alguma loja (ver lojasDoFilme)
 */
const GENEROS_FORA_DA_DESCOBERTA = '10763,10766,10767' // jornalismo, novela, talk show (episódio todo dia)
const MONETIZACAO_STREAMING = 'flatrate|free|ads'

export async function novidadesDoDia(data, provedores = [], onde = 'tudo') {
  const vod = onde === 'vod'
  const filtroStreaming = provedores.length && !vod
    ? { watch_region: 'BR', with_watch_providers: provedores.join('|'), with_watch_monetization_types: MONETIZACAO_STREAMING }
    : {}

  const [filmes, series] = await Promise.all([
    tmdb('discover/movie', {
      include_adult: false,
      ...(vod ? {} : { region: 'BR' }), // VOD: data digital de qualquer país
      with_release_type: '4', // digital
      'release_date.gte': data,
      'release_date.lte': data,
      sort_by: 'popularity.desc',
      ...filtroStreaming,
    }).catch(() => ({})),
    vod ? Promise.resolve({}) : tmdb('discover/tv', {
      include_adult: false,
      'air_date.gte': data,
      'air_date.lte': data,
      watch_region: 'BR',
      with_watch_monetization_types: MONETIZACAO_STREAMING,
      without_genres: GENEROS_FORA_DA_DESCOBERTA,
      sort_by: 'popularity.desc',
      ...filtroStreaming,
    }).catch(() => ({})),
  ])
  // só com pôster (sem pôster quase sempre é cadastro incompleto); VOD com margem,
  // porque alguns saem por não estarem em loja nenhuma
  const montar = (lista, tipo, rotulo) => (lista || [])
    .filter((x) => x.poster_path)
    .slice(0, vod ? 20 : 12)
    .map((x) => ({ ...normalizar(x, tipo), novidade: rotulo(x) }))
  return {
    filmes: montar(filmes.results, 'filme', () => (vod ? 'VOD' : 'No digital')),
    // estreia no próprio dia = série nova; senão, episódio novo de série que já existia
    series: montar(series.results, 'serie', (x) => (x.first_air_date === data ? 'Estreia' : 'Episódio novo')),
  }
}

/*
 * Lojas (aluguel/compra) de um filme em qualquer país: Brasil primeiro, depois EUA,
 * depois o país com mais lojas. Uma consulta, em cache.
 *   { regiao: 'BR', aluguel: [...], compra: [...] } ou null (não está em loja)
 */
const mapaLoja = (lista) => (lista || []).map((p) => ({ id: p.provider_id, nome: p.provider_name, logo: p.logo_path }))
export async function lojasDoFilme(id) {
  try {
    const regioes = (await tmdb(`movie/${id}/watch/providers`, {}, null))?.results || {}
    const total = (r) => (regioes[r]?.rent?.length || 0) + (regioes[r]?.buy?.length || 0)
    const regiao = ['BR', 'US', ...Object.keys(regioes).sort((a, b) => total(b) - total(a))].find((r) => total(r) > 0)
    if (!regiao) return null
    return { regiao, aluguel: mapaLoja(regioes[regiao].rent), compra: mapaLoja(regioes[regiao].buy) }
  } catch {
    return null
  }
}

/* Onde assistir um título no Brasil (cartões da Descobrir; carrega quando o cartão aparece) */
export async function ondeAssistir(tipo, id) {
  try {
    return provedoresBR(await tmdb(`${TIPOS[tipo]}/${id}/watch/providers`, {}, null))
  } catch {
    return null
  }
}

/*
 * Série na Descobrir: onde assistir + qual episódio saiu naquele dia.
 * Detalhes da série já trazem os streamings (append) e a última temporada exibida;
 * a temporada diz quais episódios foram ao ar na data. Duas consultas, em cache.
 *   episodio: "T1 · E5" (um) ou "T1 · E1–8" (vários no mesmo dia), ou null
 *   episodioAlvo: { temporada, episodio } — o primeiro do dia, para abrir a série nele
 */
export async function novidadeDaSerie(id, data) {
  try {
    const d = await tmdb(`tv/${id}`, { append_to_response: 'watch/providers' })
    const provedores = provedoresBR(d['watch/providers'])
    const temporada = d.last_episode_to_air?.season_number
    if (!temporada) return { provedores, episodio: null, episodioAlvo: null }
    const s = await tmdb(`tv/${id}/season/${temporada}`).catch(() => null)
    const doDia = (s?.episodes || []).filter((e) => e.air_date === data).map((e) => e.episode_number).sort((a, b) => a - b)
    if (!doDia.length) return { provedores, episodio: null, episodioAlvo: null }
    const numeros = doDia.length === 1 ? `E${doDia[0]}` : `E${doDia[0]}–${doDia[doDia.length - 1]}`
    return { provedores, episodio: `T${temporada} · ${numeros}`, episodioAlvo: { temporada, episodio: doDia[0] } }
  } catch {
    return { provedores: null, episodio: null, episodioAlvo: null }
  }
}

/* Em alta na semana — tipo: 'filme' | 'serie' | 'todos' */
/*
 * Populares no Brasil (admin: fila de títulos sem dublagem). Uma página do TMDB
 * (20 títulos) por chamada; com dublagem em português costuma ser o que mais se procura.
 */
export async function popularesNoBrasil(tipo, pagina = 1) {
  const d = await tmdb(`discover/${TIPOS[tipo]}`, {
    include_adult: false,
    sort_by: 'popularity.desc',
    watch_region: 'BR',
    page: pagina,
    ...(tipo === 'serie' ? { without_genres: '10763,10766,10767' } : {}), // sem jornal/novela/talk show
  })
  return {
    itens: (d.results || []).filter((x) => x.poster_path).map((x) => normalizar(x, tipo)),
    totalPaginas: Math.min(Number(d.total_pages || 1), 500),
  }
}

export async function emAlta(tipo = 'todos') {
  const alvo = tipo === 'todos' ? 'all' : TIPOS[tipo]
  const d = await tmdb(`trending/${alvo}/week`)
  const itens = (d.results || []).filter(
    (x) => tipo !== 'todos' || ['movie', 'tv'].includes(x.media_type),
  )
  return comPosterPrimeiro(itens.map((x) => normalizar(x, tipo === 'todos' ? undefined : tipo)))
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

/* Cache das filmografias já buscadas nesta sessão (por pessoa) */
const obrasCache = new Map()

/* Obras em que a pessoa atuou — filmes e séries, mais populares primeiro */
export async function obrasDoAtor(pessoaId) {
  const chaveCache = `ator:${pessoaId}`
  if (obrasCache.has(chaveCache)) return obrasCache.get(chaveCache)
  const d = await tmdb(`person/${pessoaId}/combined_credits`)
  const vistas = new Set()
  const obras = (d.cast || [])
    .filter((c) => c.media_type === 'movie' || c.media_type === 'tv')
    .map((c) => normalizar(c))
    .filter((m) => !vistas.has(m.chave) && vistas.add(m.chave))
    .sort((a, b) => b.popularidade - a.popularidade)
  const resultado = comPosterPrimeiro(obras)
  obrasCache.set(chaveCache, resultado)
  return resultado
}


/* Perfil completo de uma pessoa — usado pela tela dedicada do ator. */
const detalhesPessoaCache = new Map()

const CATEGORIAS_CREDITO_PESSOA = {
  direcao: new Set(['Director', 'Creator', 'Co-Director', 'Assistant Director', 'Second Unit Director', 'Additional Second Unit Director']),
  producao: new Set(['Producer', 'Executive Producer', 'Co-Producer', 'Associate Producer', 'Line Producer', 'Supervising Producer', 'Consulting Producer', 'Co-Executive Producer', 'Unit Production Manager', 'Production Manager', 'Production Supervisor', 'Executive In Charge Of Production']),
  roteiro: new Set(['Writer', 'Screenplay', 'Story', 'Teleplay', 'Characters', 'Original Story', 'Adaptation', 'Novel']),
}

function categoriaDoCreditoCrew(job = '') {
  if (CATEGORIAS_CREDITO_PESSOA.direcao.has(job)) return 'direcao'
  if (CATEGORIAS_CREDITO_PESSOA.producao.has(job)) return 'producao'
  if (CATEGORIAS_CREDITO_PESSOA.roteiro.has(job)) return 'roteiro'
  return 'outros'
}

function ehParticipacaoComoSiMesmo(character = '') {
  return /^(himself|herself|themselves|self)(\s*[-–—:].*)?$/i.test(String(character).trim())
}

function agruparCreditosPessoa(creditos, tipo) {
  const grupos = new Map()
  for (const c of creditos) {
    const chave = `${c.media_type}:${c.id}`
    let grupo = grupos.get(chave)
    if (!grupo) {
      const midia = normalizar(c)
      grupo = {
        ...midia,
        personagem: null,
        funcoes: [],
      }
      grupos.set(chave, grupo)
    }

    if (tipo === 'atuacao' || tipo === 'eleMesmo') {
      if (c.character) {
        // traduz depois da separação atuação × si mesmo (que olha o texto original)
        const personagens = String(personagemPtBr(c.character)).split(' / ').filter(Boolean)
        grupo.personagem = [...new Set([...(grupo.personagem ? grupo.personagem.split(' / ') : []), ...personagens])].join(' / ') || null
      }
      if (c.media_type === 'tv') {
        grupo.episodios = Math.max(grupo.episodios || 0, Number(c.episode_count) || 0)
      }
    } else if (c.job && !grupo.funcoes.includes(c.job)) {
      grupo.funcoes.push(c.job)
    }
  }

  return [...grupos.values()]
    .map((obra) => ({
      ...obra,
      funcoes: obra.funcoes?.sort((a, b) => a.localeCompare(b, 'en')) || [],
    }))
    .sort((a, b) => b.popularidade - a.popularidade || String(b.ano || '').localeCompare(String(a.ano || '')))
}

/*
 * Local de nascimento e área de uma pessoa (para confirmar dubladores na importação).
 * 1 consulta leve por pessoa, em cache. { localNascimento, area } ou null.
 */
const origemPessoaCache = new Map()
export function origemDaPessoa(pessoaId) {
  const id = Number(pessoaId)
  if (!id) return Promise.resolve(null)
  if (!origemPessoaCache.has(id)) {
    origemPessoaCache.set(id, tmdb(`person/${id}`, {}, 'en-US')
      .then((d) => ({ localNascimento: d?.place_of_birth || '', area: d?.known_for_department || '' }))
      .catch(() => null))
  }
  return origemPessoaCache.get(id)
}

export async function detalhesAtor(pessoaId) {
  const id = Number(pessoaId)
  if (!Number.isFinite(id) || id <= 0) throw new Error('Pessoa inválida')
  if (detalhesPessoaCache.has(id)) return detalhesPessoaCache.get(id)

  const d = await tmdb(`person/${id}`, {
    append_to_response: 'combined_credits,external_ids',
  })

  let biografia = d.biography || ''
  if (!biografia) {
    try {
      const en = await tmdb(`person/${id}`, {}, 'en-US')
      biografia = en.biography || ''
    } catch {
      /* segue sem biografia */
    }
  }

  const creditos = (d.combined_credits || {})
  const cast = (creditos.cast || []).filter((c) => c.media_type === 'movie' || c.media_type === 'tv')
  const crew = (creditos.crew || []).filter((c) => c.media_type === 'movie' || c.media_type === 'tv')

  // Tudo é derivado do mesmo combined_credits: trocar de aba não dispara nenhuma chamada adicional.
  const atuacao = cast.filter((c) => !ehParticipacaoComoSiMesmo(c.character))
  const eleMesmo = cast.filter((c) => ehParticipacaoComoSiMesmo(c.character))

  const creditosPorCategoria = {
    atuacao: agruparCreditosPessoa(atuacao, 'atuacao'),
    eleMesmo: agruparCreditosPessoa(eleMesmo, 'eleMesmo'),
    direcao: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'direcao'), 'direcao'),
    producao: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'producao'), 'producao'),
    roteiro: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'roteiro'), 'roteiro'),
    outros: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'outros'), 'outros'),
  }

  // Mantém `obras` por compatibilidade com o restante da aplicação: agora representa atuação.
  const perfil = {
    id,
    nome: d.name || `Pessoa ${id}`,
    foto: d.profile_path || null,
    biografia,
    departamento: d.known_for_department || 'Acting',
    nascimento: d.birthday || null,
    falecimento: d.deathday || null,
    localNascimento: d.place_of_birth || null,
    imdb: d.external_ids?.imdb_id || null,
    obras: creditosPorCategoria.atuacao,
    creditos: creditosPorCategoria,
  }
  detalhesPessoaCache.set(id, perfil)
  return perfil
}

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
    const d = await tmdb(`watch/providers/${TIPOS[tipo]}`, { watch_region: 'BR' })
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
