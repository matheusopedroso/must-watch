/*
 Cliente do TMDB: a chave, a função tmdb() (timeout, retry, fila de concorrência,
 deduplicação) e o cache em memória/localStorage com validade por tipo de consulta.

 Toda comunicação com o TMDB (e o OMDb, via Cloud Function) passa por esta pasta, e as telas
 nunca recebem os dados crus: tudo sai no formato de normalizar(). Cada tela importa direto do
 módulo do assunto (sem um arquivo que reúna todos: ele puxava a pasta inteira para a abertura):
   cliente      chave, tmdb() (timeout, retry, fila), cache e "esquecer"
   imagens      endereços e srcset das imagens
   formato      normalizar() — filme e série no mesmo objeto
   detalhes     detalhes completos, ficha técnica, classificação, trailers, notas
   series       temporadas, episódios e participação de pessoas
   relacionados coleção, mais deste elenco, carrossel da Início, recomendações
   descoberta   discover, novidades, onde assistir, populares, em alta
   busca        títulos, pessoas, palavras-chave e gêneros
   pessoas      filmografia e perfil de atores e diretores
   listas       por palavra-chave, por gênero e provedores
*/
import { TIPOS } from '@/utils/midia'
import { modoTesteAtivo, economia, lerCopia, guardarCopia } from '@/services/modoTeste'
import { idiomaAtual } from '@/utils/regiao'
import { chaveTmdb } from '@/utils/dadosIniciais'
import { respostaInicialTmdb } from '@/services/dadosIniciais'

const TMDB_KEY = import.meta.env.VITE_TMDB_KEY
const BASE = 'https://api.themoviedb.org/3'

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

/* Caches em memória de séries e pessoas: ficam aqui porque as funções de "esquecer"
   abaixo também os limpam (séries e pessoas importam daqui) */
export const temporadasCache = new Map()
export const detalhesEpisodioCache = new Map()
export const detalhesPessoaCache = new Map()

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

/*
 * Chamada genérica — parâmetros vazios são ignorados.
 * `idioma` omitido = o escolhido pela pessoa (utils/regiao.js). `null` = sem idioma nenhum
 * na URL, que é o que algumas rotas pedem (ex.: watch/providers, que devolve todas as regiões).
 */
export async function tmdb(caminho, params = {}, idioma) {
  if (!TMDB_KEY) throw new Error('TMDB sem chave configurada')

  const url = new URL(`${BASE}/${caminho}`)
  url.searchParams.set('api_key', TMDB_KEY)
  const lingua = idioma === undefined ? idiomaAtual() : idioma
  if (lingua) url.searchParams.set('language', lingua)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  }

  const chave = url.toString()
  // o endereço sem a chave (montado como o servidor monta: utils/dadosIniciais.js)
  const chaveCache = chaveTmdb(caminho, params, lingua)
  const ttl = ttlDoCache(caminho)

  const cacheMemoria = cacheMemoriaLer(chaveCache)
  if (cacheMemoria !== null) return cacheMemoria

  const cacheLocal = cacheLocalLer(chaveCache)
  if (cacheLocal !== null) return cacheLocal

  // a página do título já veio com a resposta no HTML (functions/previaLink.js): sem ir ao TMDB
  const inicial = respostaInicialTmdb(chaveCache)
  if (inicial) {
    cacheMemoriaDefinir(chaveCache, inicial, Date.now() + ttl)
    return inicial
  }

  // modo de teste: respostas congeladas no aparelho (as listas e os títulos não mudam)
  if (modoTesteAtivo()) {
    const congelada = await lerCopia(`tmdb:${chaveCache}`)
    if (congelada !== undefined) {
      economia.tmdb += 1
      cacheMemoriaDefinir(chaveCache, congelada, Date.now() + ttl)
      return congelada
    }
  }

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
          if (modoTesteAtivo()) guardarCopia(`tmdb:${chaveCache}`, dados)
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
