const crypto = require('node:crypto')
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
const { defineSecret, defineString } = require('firebase-functions/params')

initializeApp()
const db = getFirestore()

const TRAKT_CLIENT_ID = defineSecret('TRAKT_CLIENT_ID')
const TRAKT_CLIENT_SECRET = defineSecret('TRAKT_CLIENT_SECRET')
const OMDB_KEY = defineSecret('OMDB_KEY')
const TRAKT_SECRETS = [TRAKT_CLIENT_ID, TRAKT_CLIENT_SECRET]
const TRAKT_REDIRECT_URI = defineString('TRAKT_REDIRECT_URI', {
  default: 'https://southamerica-east1-filmtoday-1276.cloudfunctions.net/traktOAuthCallback',
})
const MUST_WATCH_ORIGIN = defineString('MUST_WATCH_ORIGIN', {
  default: 'https://mustwatch-app.web.app',
})

const REGION_OPTIONS = { region: 'southamerica-east1' }
const STATE_TTL_MS = 10 * 60 * 1000
const TRAKT_API = 'https://api.trakt.tv'
const TRAKT_AUTH = 'https://auth.trakt.tv'
// O Trakt fica atrás do Cloudflare, que bloqueia (HTTP 403) requisições sem um
// User-Agent identificável. O fetch do Node manda só "node", o que não basta.
const USER_AGENT = 'MustWatch/1.0 (+https://mustwatch-app.web.app)'


/*
 * App Check: com EXIGIR_APP_CHECK=true (functions/.env.<projeto>), toda função chamável
 * recusa pedidos sem o token do app. Deixe false até o app publicado já enviar o token
 * (Console → App Check → métricas mostram a % de pedidos verificados).
 */
const EXIGIR_APP_CHECK = process.env.EXIGIR_APP_CHECK === 'true'

function authRequired(request) {
  if (EXIGIR_APP_CHECK && !request.app) {
    throw new HttpsError('failed-precondition', 'Pedido não veio do app Must Watch.')
  }
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'É necessário estar autenticado no Firebase.')
  }
  return request.auth.uid
}

function traktHeaders() {
  return {
    accept: 'application/json',
    'trakt-api-version': '2',
    'trakt-api-key': TRAKT_CLIENT_ID.value(),
    'user-agent': USER_AGENT,
  }
}

/* Monta o erro com o máximo de contexto possível para aparecer nos logs */
function erroTrakt(prefixo, response, data, texto) {
  const detalhe = data?.error_description || data?.error || data?.message || texto.slice(0, 200)
  const erro = new Error(`${prefixo} ${response.status}${detalhe ? `: ${detalhe}` : ''}`)
  erro.status = response.status
  erro.trakt = data
  // 403 sem JSON = bloqueio do Cloudflare, não problema de autorização
  erro.bloqueado = response.status === 403 && !data
  return erro
}

/*
  Traduz falhas do Trakt para erros que o app entende.
  Só "unauthenticated" faz o app mostrar a conta como desconectada — por isso ele
  é usado apenas quando a autorização realmente não vale mais (401 / invalid_grant).
*/
function paraHttpsError(error, acao) {
  console.error(`[Must Watch] Falha ao ${acao}:`, error?.message || error, {
    status: error?.status,
    bloqueado: Boolean(error?.bloqueado),
  })
  if (error instanceof HttpsError) return error
  const status = Number(error?.status || 0)
  if (status === 401 || error?.trakt?.error === 'invalid_grant') {
    return new HttpsError('unauthenticated', 'A autorização do Trakt expirou. Conecte a conta novamente.')
  }
  if (status === 403) {
    return new HttpsError(
      'unavailable',
      'O Trakt recusou a conexão agora (bloqueio temporário do lado deles). Tente de novo mais tarde.',
    )
  }
  if (status === 420 || status === 429) {
    return new HttpsError('resource-exhausted', 'Muitas requisições ao Trakt. Aguarde alguns minutos e tente de novo.')
  }
  if (status >= 500) {
    return new HttpsError('unavailable', 'O Trakt está instável no momento. Tente de novo mais tarde.')
  }
  return new HttpsError('internal', `Não foi possível ${acao}.`)
}

async function traktFetch(path, { token = null, method = 'GET', body } = {}) {
  const headers = {
    ...traktHeaders(),
    ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  }

  const response = await fetch(`${TRAKT_API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const texto = await response.text()
  let data = null
  try {
    data = texto ? JSON.parse(texto) : null
  } catch {
    data = null
  }

  if (!response.ok) throw erroTrakt('Trakt', response, data, texto)

  return { data, headers: response.headers }
}

async function trocarToken(body) {
  const response = await fetch(`${TRAKT_AUTH}/oauth/token`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'trakt-api-version': '2',
      'user-agent': USER_AGENT,
    },
    body: JSON.stringify(body),
  })

  const texto = await response.text()
  let data = null
  try {
    data = texto ? JSON.parse(texto) : null
  } catch {
    data = null
  }

  if (!response.ok) throw erroTrakt('Trakt OAuth', response, data, texto)

  return data
}

function integracaoRef(uid) {
  return db.doc(`usuarios/${uid}/integracoes/trakt`)
}

async function obterIntegracao(uid) {
  const snap = await integracaoRef(uid).get()
  return snap.exists ? snap.data() : null
}

async function obterTokenValido(uid, { forcarRefresh = false } = {}) {
  const ref = integracaoRef(uid)
  const agora = Date.now()
  const atualSnap = await ref.get()
  if (!atualSnap.exists) return null

  const atual = atualSnap.data() || {}
  if (!atual?.refreshToken || !atual?.accessToken) return null

  if (!forcarRefresh && Number(atual.expiresAt || 0) > agora + 60_000) {
    return atual.accessToken
  }

  const lockToken = crypto.randomBytes(16).toString('hex')
  const lockExpiraEm = Date.now() + 20_000
  let deveRenovar = false

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return

    const dados = snap.data() || {}
    const expiraEm = Number(dados.expiresAt || 0)
    const lockAtual = Number(dados.refreshLockExpiraEm || 0)

    // Se outro refresh já deixou um token novo disponível, use-o.
    if (!forcarRefresh && expiraEm > Date.now() + 60_000) return
    if (forcarRefresh && expiraEm > Date.now() + 60_000 && dados.accessToken !== atual.accessToken) return
    if (lockAtual > Date.now()) return

    tx.set(ref, {
      refreshLockToken: lockToken,
      refreshLockExpiraEm: lockExpiraEm,
      atualizadoEm: Date.now(),
    }, { merge: true })
    deveRenovar = true
  })

  if (!deveRenovar) {
    for (let tentativa = 0; tentativa < 12; tentativa += 1) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      const depoisSnap = await ref.get()
      if (!depoisSnap.exists) return null
      const depois = depoisSnap.data() || {}
      if (Number(depois.expiresAt || 0) > Date.now() + 60_000 && depois.accessToken) {
        return depois.accessToken
      }
    }

    return obterTokenValido(uid, { forcarRefresh })
  }

  try {
    // Releia o documento depois de adquirir o lock. Outra instância pode ter
    // atualizado o refresh token pouco antes desta requisição ganhar o lock.
    const bloqueadoSnap = await ref.get()
    const bloqueado = bloqueadoSnap.exists ? (bloqueadoSnap.data() || {}) : null
    if (!bloqueado?.refreshToken) return null

    const novo = await trocarToken({
      refresh_token: bloqueado.refreshToken,
      client_id: TRAKT_CLIENT_ID.value(),
      client_secret: TRAKT_CLIENT_SECRET.value(),
      redirect_uri: TRAKT_REDIRECT_URI.value(),
      grant_type: 'refresh_token',
    })

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) return
      const dados = snap.data() || {}
      if (dados.refreshLockToken !== lockToken) return

      tx.set(ref, {
        accessToken: novo.access_token,
        refreshToken: novo.refresh_token || bloqueado.refreshToken,
        expiresAt: Date.now() + Number(novo.expires_in || 604800) * 1000,
        atualizadoEm: Date.now(),
        refreshLockToken: null,
        refreshLockExpiraEm: 0,
      }, { merge: true })
    })

    return novo.access_token
  } catch (error) {
    if (error?.trakt?.error === 'invalid_grant') {
      // Outra requisição pode ter vencido a corrida e já rotacionado o token.
      const depoisSnap = await ref.get()
      const depois = depoisSnap.exists ? (depoisSnap.data() || {}) : null
      if (depois && Number(depois.expiresAt || 0) > Date.now() + 60_000 && depois.accessToken) {
        return depois.accessToken
      }
      // O refresh token não vale mais: apaga os tokens e marca que precisa reconectar.
      // Continuar tentando só gera uma sequência de 401, e o Cloudflare do Trakt
      // costuma bloquear temporariamente quem faz muitas requisições com erro.
      await ref.set(
        {
          accessToken: null,
          refreshToken: null,
          expiresAt: 0,
          precisaReconectar: true,
          refreshLockToken: null,
          refreshLockExpiraEm: 0,
          atualizadoEm: Date.now(),
        },
        { merge: true },
      )
    } else {
      await ref.set({ refreshLockToken: null, refreshLockExpiraEm: 0, atualizadoEm: Date.now() }, { merge: true })
    }
    throw error
  }
}

async function traktFetchAutenticado(uid, path, options = {}) {
  let token = await obterTokenValido(uid)
  if (!token) return { data: null, headers: null, conectado: false }

  try {
    return await traktFetch(path, { ...options, token })
  } catch (error) {
    if (error?.status !== 401) throw error
    // Um access token pode ser revogado/invalidado antes de expiresAt. Nesse
    // caso forçamos uma rotação e repetimos exatamente uma vez.
    token = await obterTokenValido(uid, { forcarRefresh: true })
    if (!token) return { data: null, headers: null, conectado: false }
    return traktFetch(path, { ...options, token })
  }
}
/*
  Converte a data do Trakt em milissegundos. Sem data válida devolve 0.
  (Antes devolvia a hora atual — e todo item sem data virava "assistido agora",
  o que jogava as séries sempre para o topo.)
*/
function timestampMs(valor) {
  if (!valor) return 0
  const ms = Date.parse(valor)
  return Number.isFinite(ms) ? ms : 0
}

function chaveEpisodio(serieId, temporada, episodio) {
  return `serie:${serieId}:s${temporada}e${episodio}`
}


// O helper acima não pode carregar o token por conta própria; esta função substitui
// o fechamento para manter o código de sincronização simples e explícito.
async function listarTodosComToken(uid, endpoint) {
  const resultados = []
  let pagina = 1

  for (let tentativa = 0; tentativa < 50; tentativa += 1) {
    const separador = endpoint.includes('?') ? '&' : '?'
    const resposta = await traktFetchAutenticado(uid, `${endpoint}${separador}page=${pagina}&limit=100`)
    if (resposta.conectado === false) return { resultados, conectado: false }

    const paginaItens = Array.isArray(resposta.data) ? resposta.data : []
    resultados.push(...paginaItens)
    const totalPaginas = Number(resposta.headers?.get('x-pagination-page-count') || 1)
    if (pagina >= totalPaginas || paginaItens.length === 0) break
    pagina += 1
  }

  return { resultados, conectado: true }
}

/*
 * Marca de atividade do Trakt (/sync/last_activities): muda quando algo é assistido
 * (em qualquer app ligado ao Trakt). Igual à da última sincronização = nada novo:
 * a sincronização termina sem ler o histórico do banco (antes lia tudo a cada abertura do app).
 */
async function atividadeTrakt(uid) {
  const r = await traktFetchAutenticado(uid, '/sync/last_activities')
  if (r.conectado === false) return null
  const d = r.data || {}
  return `${d.movies?.watched_at || ''}|${d.episodes?.watched_at || ''}`
}

async function sincronizarHistorico(uid, { forcar = false } = {}) {
  const atividade = await atividadeTrakt(uid)
  if (atividade === null) return { conectado: false, filmesImportados: 0, seriesImportadas: 0, episodiosImportados: 0 }
  if (!forcar) {
    const integracao = await obterIntegracao(uid)
    if (integracao?.ultimaAtividade && integracao.ultimaAtividade === atividade) {
      const ultimaSincronizacao = Date.now()
      await integracaoRef(uid).set({ ultimaSincronizacao }, { merge: true })
      return { conectado: true, semMudancas: true, ultimaSincronizacao, filmesImportados: 0, seriesImportadas: 0, episodiosImportados: 0, alteracoes: 0 }
    }
  }

  // Em sequência (e não em paralelo): se o token precisar ser renovado, só uma
  // chamada faz o refresh. O refresh token do Trakt só pode ser usado uma vez.
  const filmesResposta = await listarTodosComToken(uid, '/users/me/watched/movies')
  const seriesResposta = await listarTodosComToken(uid, '/users/me/watched/shows')
  if (!filmesResposta.conectado || !seriesResposta.conectado) {
    return { conectado: false, filmesImportados: 0, seriesImportadas: 0, episodiosImportados: 0 }
  }
  const filmes = filmesResposta.resultados
  const series = seriesResposta.resultados

  const historicoRef = db.collection(`usuarios/${uid}/historico`)
  const episodiosRef = db.collection(`usuarios/${uid}/episodiosVistos`)
  const [historicoSnap, episodiosSnap] = await Promise.all([
    historicoRef.get(),
    episodiosRef.get(),
  ])

  const historicoExistente = new Map(historicoSnap.docs.map((doc) => [doc.id, doc.data()]))
  const episodiosExistentes = new Map(episodiosSnap.docs.map((doc) => [doc.id, doc.data()]))
  const escritas = []

  /*
    Filmes: todo filme do Trakt recebe/atualiza `ultimaAssistidaEm` (a data real
    da última vez que foi assistido). É ela que ordena o Continuar Assistindo.
    Em filmes que já existem, só esse campo é atualizado — pôster, nota pessoal
    etc. ficam como estão (o batch usa merge).
  */
  for (const linha of filmes) {
    const tmdbId = Number(linha?.movie?.ids?.tmdb || 0)
    if (!tmdbId) continue

    const chave = `filme:${tmdbId}`
    const docId = encodeURIComponent(chave)
    const quando = timestampMs(linha?.last_watched_at)
    let existente = historicoExistente.get(docId)
    // lápide (tirado no app): respeita, a não ser que tenha sido assistido de novo depois
    if (existente?.removido) {
      if (!quando || quando <= Number(existente.atualizadoEm || 0)) continue
      existente = null // recria o item completo
    }

    if (existente) {
      if (!quando || Number(existente.ultimaAssistidaEm || 0) === quando) continue
      escritas.push({
        ref: historicoRef.doc(docId),
        data: { ultimaAssistidaEm: quando, atualizadoEm: Date.now() },
      })
      continue
    }

    escritas.push({
      ref: historicoRef.doc(docId),
      data: {
        chave,
        tipo: 'filme',
        id: tmdbId,
        titulo: linha?.movie?.title || `Filme ${tmdbId}`,
        ano: Number(linha?.movie?.year || 0) || null,
        poster: null,
        nota: null,
        genero: null,
        imdb: linha?.movie?.ids?.imdb || null,
        visto: 'antes',
        quando: null,
        notaUsuario: null,
        origem: 'trakt',
        ultimaAssistidaEm: quando || null,
        adicionado: quando || Date.now(),
        atualizadoEm: Date.now(),
      },
    })
  }

  let episodiosImportados = 0
  let seriesImportadas = 0

  for (const linha of series) {
    const serieId = Number(linha?.show?.ids?.tmdb || 0)
    if (!serieId) continue

    const serieChave = `serie:${serieId}`
    const serieDocId = encodeURIComponent(serieChave)
    const temporadas = Array.isArray(linha?.seasons) ? linha.seasons : []
    // Data mais recente da série: a do próprio item ou a do último episódio
    let ultimoQuando = timestampMs(linha?.last_watched_at)

    for (const temporada of temporadas) {
      const seasonNumber = Number(temporada?.number || 0)
      if (!seasonNumber) continue
      const episodios = Array.isArray(temporada?.episodes) ? temporada.episodes : []

      for (const episodio of episodios) {
        const episodeNumber = Number(episodio?.number || 0)
        if (!episodeNumber) continue
        // Em /watched/shows o campo do episódio é `last_watched_at`
        // (não existe `watched_at` nessa resposta).
        const quando = timestampMs(episodio?.last_watched_at || episodio?.watched_at) || timestampMs(linha?.last_watched_at)
        if (!quando) continue
        ultimoQuando = Math.max(ultimoQuando, quando)

        const chave = chaveEpisodio(serieId, seasonNumber, episodeNumber)
        const docId = encodeURIComponent(chave)
        const existente = episodiosExistentes.get(docId)
        // desmarcado no app (lápide): só volta se foi assistido de novo depois
        if (existente?.removido && quando <= Number(existente.atualizadoEm || 0)) continue
        // Regrava sempre que a data for diferente: corrige as datas erradas
        // antigas (que tinham a hora da sincronização e nunca eram trocadas).
        if (existente && !existente.removido && Number(existente.quando || 0) === quando) continue

        escritas.push({
          ref: episodiosRef.doc(docId),
          data: { chave, quando, atualizadoEm: Date.now() },
        })
        episodiosImportados += 1
      }
    }

    if (!ultimoQuando) continue
    let existente = historicoExistente.get(serieDocId)
    if (existente?.removido) {
      if (ultimoQuando <= Number(existente.atualizadoEm || 0)) continue
      existente = null // assistiu de novo depois de tirar: recria completo
    }

    if (existente) {
      if (Number(existente.ultimaAssistidaEm || 0) === ultimoQuando) continue
      escritas.push({
        ref: historicoRef.doc(serieDocId),
        data: { ultimaAssistidaEm: ultimoQuando, atualizadoEm: Date.now() },
      })
      continue
    }

    escritas.push({
      ref: historicoRef.doc(serieDocId),
      data: {
        chave: serieChave,
        tipo: 'serie',
        id: serieId,
        titulo: linha?.show?.title || `Série ${serieId}`,
        ano: Number(linha?.show?.year || 0) || null,
        poster: null,
        nota: null,
        genero: null,
        imdb: linha?.show?.ids?.imdb || null,
        visto: 'antes',
        quando: null,
        notaUsuario: null,
        origem: 'trakt',
        ultimaAssistidaEm: ultimoQuando,
        adicionado: ultimoQuando,
        atualizadoEm: Date.now(),
      },
    })
    seriesImportadas += 1
  }

  // `sinc` (hora do servidor): os aparelhos buscam só o que mudou; `removido: false` desfaz lápide
  const { FieldValue } = require('firebase-admin/firestore')
  for (let i = 0; i < escritas.length; i += 400) {
    const batch = db.batch()
    const parte = escritas.slice(i, i + 400)
    for (const escrita of parte) batch.set(escrita.ref, { ...escrita.data, removido: false, sinc: FieldValue.serverTimestamp() }, { merge: true })
    await batch.commit()
  }

  const ultimaSincronizacao = Date.now()
  await integracaoRef(uid).set({ ultimaSincronizacao, ultimaAtividade: atividade, atualizadoEm: ultimaSincronizacao }, { merge: true })

  return {
    conectado: true,
    ultimaSincronizacao,
    filmesImportados: filmes.length,
    seriesImportadas,
    episodiosImportados,
    alteracoes: escritas.length,
  }
}

exports.traktAuthStart = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  const state = crypto.randomBytes(24).toString('hex')
  await db.doc(`traktOAuthStates/${state}`).set({
    uid,
    criadoEm: Date.now(),
    expiraEm: Date.now() + STATE_TTL_MS,
  })

  const url = new URL(`${TRAKT_AUTH}/oauth/authorize`)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', TRAKT_CLIENT_ID.value())
  url.searchParams.set('redirect_uri', TRAKT_REDIRECT_URI.value())
  url.searchParams.set('state', state)

  return { url: url.toString() }
})

exports.traktOAuthCallback = onRequest({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (req, res) => {
  const state = String(req.query.state || '')
  const code = String(req.query.code || '')
  const erro = String(req.query.error || '')

  if (erro) {
    return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=error&motivo=${encodeURIComponent(erro)}`)
  }

  if (!state || !code) {
    return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=error&motivo=Resposta%20incompleta%20do%20Trakt`)
  }

  try {
    const stateRef = db.doc(`traktOAuthStates/${state}`)
    const stateSnap = await stateRef.get()
    if (!stateSnap.exists) {
      return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=error&motivo=Estado%20expirado`)
    }

    const stateData = stateSnap.data()
    await stateRef.delete()

    if (Number(stateData?.expiraEm || 0) < Date.now()) {
      return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=error&motivo=Estado%20expirado`)
    }

    const token = await trocarToken({
      code,
      client_id: TRAKT_CLIENT_ID.value(),
      client_secret: TRAKT_CLIENT_SECRET.value(),
      redirect_uri: TRAKT_REDIRECT_URI.value(),
      grant_type: 'authorization_code',
    })

    await integracaoRef(stateData.uid).set({
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: Date.now() + Number(token.expires_in || 604800) * 1000,
      conectadoEm: Date.now(),
      atualizadoEm: Date.now(),
      ultimaSincronizacao: null,
      precisaReconectar: false,
    }, { merge: true })

    return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=connected`)
  } catch (error) {
    const motivo = paraHttpsError(error, 'autorizar o Trakt').message
    return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=error&motivo=${encodeURIComponent(motivo)}`)
  }
})

exports.traktStatus = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  try {
    const integracao = await obterIntegracao(uid)
    if (!integracao?.refreshToken) {
      return { conectado: false, precisaReconectar: Boolean(integracao?.precisaReconectar) }
    }

    // Não consulta a API do Trakt (GET) só para saber se está conectado:
    // desde set/2026 o Cloudflare do Trakt vem recusando GETs vindos de
    // servidores, e isso fazia o app acusar erro a cada abertura. Basta ter
    // um token válido — renová-lo usa POST /oauth/token, que continua liberado.
    const token = await obterTokenValido(uid)
    if (!token) return { conectado: false, precisaReconectar: true }

    const atualizada = await obterIntegracao(uid)
    return {
      conectado: true,
      ultimaSincronizacao: atualizada?.ultimaSincronizacao || null,
    }
  } catch (error) {
    throw paraHttpsError(error, 'verificar a conexão com o Trakt')
  }
})

exports.traktSync = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS, timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const uid = authRequired(request)
  try {
    return await sincronizarHistorico(uid, { forcar: request.data?.forcar === true })
  } catch (error) {
    throw paraHttpsError(error, 'sincronizar o histórico do Trakt')
  }
})

exports.traktSetWatched = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  const data = request.data || {}
  let token
  try {
    token = await obterTokenValido(uid)
  } catch (error) {
    throw paraHttpsError(error, 'atualizar o histórico no Trakt')
  }
  if (!token) return { conectado: false }

  const visto = Boolean(data.visto)
  const quando = new Date(Number(data.quando || Date.now())).toISOString()
  let endpoint = '/sync/history'
  let body

  if (data.tipo === 'filme' && Number(data.tmdbId)) {
    body = {
      movies: [{
        ids: { tmdb: Number(data.tmdbId) },
        ...(visto ? { watched_at: quando } : {}),
      }],
    }
  } else if (data.tipo === 'episodio' && Number(data.tmdbId) && Number(data.temporada) && Number(data.episodio)) {
    body = {
      shows: [{
        ids: { tmdb: Number(data.tmdbId) },
        seasons: [{
          number: Number(data.temporada),
          episodes: [{
            number: Number(data.episodio),
            ...(visto ? { watched_at: quando } : {}),
          }],
        }],
      }],
    }
  } else if (data.tipo === 'episodios' && Number(data.tmdbId) && Number(data.temporada) && Array.isArray(data.episodios) && data.episodios.length) {
    const numeros = data.episodios.map((numero) => Number(numero)).filter(Boolean)
    if (!numeros.length) {
      throw new HttpsError('invalid-argument', 'Nenhum episódio válido foi informado.')
    }
    body = {
      shows: [{
        ids: { tmdb: Number(data.tmdbId) },
        seasons: [{
          number: Number(data.temporada),
          episodes: numeros.map((numero) => ({
            number: numero,
            ...(visto ? { watched_at: quando } : {}),
          })),
        }],
      }],
    }
  } else {
    throw new HttpsError('invalid-argument', 'Dados insuficientes para sincronizar esse item com o Trakt.')
  }

  if (!visto) endpoint = '/sync/history/remove'

  try {
    // se o app estava em dia com o Trakt antes desta marcação, a marca de atividade nova
    // (causada por ela mesma) não deve disparar uma sincronização completa depois
    const [antes, integracao] = await Promise.all([atividadeTrakt(uid).catch(() => null), obterIntegracao(uid)])
    await traktFetchAutenticado(uid, endpoint, { method: 'POST', body })
    if (antes && integracao?.ultimaAtividade === antes) {
      const depois = await atividadeTrakt(uid).catch(() => null)
      if (depois) await integracaoRef(uid).set({ ultimaAtividade: depois }, { merge: true })
    }
    return { conectado: true }
  } catch (error) {
    throw paraHttpsError(error, 'atualizar o histórico no Trakt')
  }
})

exports.traktDisconnect = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  await integracaoRef(uid).delete()
  return { conectado: false }
})


/* ------------------------------------------------------------------
 * Dublagem Wiki (Fandom): a API não libera CORS para o navegador,
 * então o app busca por aqui. Só admin, e só as duas consultas que
 * o importador usa (busca de páginas e wikitexto de uma página).
 * ------------------------------------------------------------------ */
const DUBLAGEM_WIKI_API = 'https://dublagem.fandom.com/api.php'

async function consultarDublagemWiki(params) {
  const url = new URL(DUBLAGEM_WIKI_API)
  Object.entries({ format: 'json', ...params }).forEach(([k, v]) => url.searchParams.set(k, v))
  let resposta
  try {
    resposta = await fetch(url, { headers: { accept: 'application/json', 'user-agent': USER_AGENT } })
  } catch (erro) {
    console.error('[dublagemWiki] falha de rede ao chamar a wiki:', erro?.message || erro)
    throw new HttpsError('unavailable', 'Não foi possível conectar à wiki.')
  }
  const texto = await resposta.text()
  if (!resposta.ok) {
    // registra o motivo para aparecer nos logs da função (ex.: 403 do Cloudflare)
    console.error('[dublagemWiki] wiki respondeu', resposta.status, {
      servidor: resposta.headers.get('server'),
      cfRay: resposta.headers.get('cf-ray'),
      inicio: texto.slice(0, 300),
    })
    throw new HttpsError('unavailable', `A wiki respondeu ${resposta.status}.`)
  }
  let dados
  try {
    dados = JSON.parse(texto)
  } catch {
    console.error('[dublagemWiki] resposta não é JSON:', texto.slice(0, 300))
    throw new HttpsError('unavailable', 'A wiki devolveu uma resposta inesperada.')
  }
  if (dados?.error) throw new HttpsError('not-found', dados.error.info || 'Página não encontrada na wiki.')
  return dados
}

exports.dublagemWiki = onCall({ ...REGION_OPTIONS, timeoutSeconds: 30 }, async (request) => {
  authRequired(request)
  if (request.auth?.token?.admin !== true) {
    throw new HttpsError('permission-denied', 'Só administradores podem importar dublagens.')
  }

  const acao = String(request.data?.acao || '')
  if (acao === 'buscar') {
    const termo = String(request.data?.termo || '').trim().slice(0, 200)
    if (termo.length < 2) return { paginas: [] }
    const dados = await consultarDublagemWiki({
      action: 'query', list: 'search', srsearch: termo, srlimit: '8', srnamespace: '0',
    })
    return { paginas: (dados?.query?.search || []).map((r) => String(r.title)) }
  }

  if (acao === 'pagina') {
    const titulo = String(request.data?.titulo || '').trim().slice(0, 300)
    if (!titulo) throw new HttpsError('invalid-argument', 'Informe o título da página.')
    const dados = await consultarDublagemWiki({ action: 'parse', page: titulo, prop: 'wikitext', redirects: '1' })
    return {
      titulo: String(dados?.parse?.title || titulo),
      wikitexto: String(dados?.parse?.wikitext?.['*'] ?? ''),
      pageid: Number(dados?.parse?.pageid) || null, // número fixo da página
      revid: Number(dados?.parse?.revid) || null,   // edição lida
    }
  }

  if (acao === 'imagem') {
    const arquivo = String(request.data?.arquivo || '').trim().replace(/^(Arquivo|File):/i, '').slice(0, 300)
    if (!arquivo) throw new HttpsError('invalid-argument', 'Informe o arquivo.')
    const dados = await consultarDublagemWiki({ action: 'query', titles: `File:${arquivo}`, prop: 'imageinfo', iiprop: 'url' })
    const pagina = Object.values(dados?.query?.pages || {})[0]
    return { url: pagina?.imageinfo?.[0]?.url || null }
  }

  if (acao === 'categoria') {
    const categoria = String(request.data?.categoria || '').trim().replace(/^Categoria:/i, '').slice(0, 200)
    if (!categoria) throw new HttpsError('invalid-argument', 'Informe a categoria.')
    const params = {
      action: 'query', list: 'categorymembers', cmtitle: `Categoria:${categoria}`,
      cmlimit: '50', cmnamespace: '0', cmtype: 'page',
    }
    if (request.data?.continuar) params.cmcontinue = String(request.data.continuar).slice(0, 300)
    const dados = await consultarDublagemWiki(params)
    const membros = dados?.query?.categorymembers || []
    return {
      titulos: membros.map((p) => String(p.title)),
      pageids: membros.map((p) => Number(p.pageid) || null),
      continuar: dados?.continue?.cmcontinue || null,
    }
  }

  throw new HttpsError('invalid-argument', 'Ação desconhecida.')
})

/* ------------------------------------------------------------------
 * Convites (beta fechado): quem tem um código vira testador.
 *   convites/{codigo} = { limite, usos, usadoPor: { uid: ms }, expiraEm, ativo, nota, criadoEm }
 * O admin cria os códigos pelo app (regras: só admin lê/grava). O resgate é
 * feito aqui porque só o Admin SDK grava a Custom Claim `testador` — e para o
 * código nunca ser validado no navegador.
 * ------------------------------------------------------------------ */
const FORMATO_CONVITE = /^MW-[A-Z0-9]{4}-[A-Z0-9]{4}$/
const TENTATIVAS_CONVITE = { maximo: 8, janelaMs: 60 * 60 * 1000 } // contra força bruta, por conta

async function registrarFalhaConvite(uid) {
  const ref = db.collection('convitesTentativas').doc(uid)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const agora = Date.now()
    const dados = snap.exists ? snap.data() : null
    const dentroDaJanela = dados && agora - Number(dados.desde || 0) < TENTATIVAS_CONVITE.janelaMs
    tx.set(ref, dentroDaJanela ? { desde: dados.desde, falhas: Number(dados.falhas || 0) + 1 } : { desde: agora, falhas: 1 })
  })
}

async function bloqueadoPorTentativas(uid) {
  const snap = await db.collection('convitesTentativas').doc(uid).get()
  if (!snap.exists) return false
  const { desde = 0, falhas = 0 } = snap.data()
  return Date.now() - desde < TENTATIVAS_CONVITE.janelaMs && falhas >= TENTATIVAS_CONVITE.maximo
}

exports.resgatarConvite = onCall(REGION_OPTIONS, async (request) => {
  const uid = authRequired(request)
  const token = request.auth.token || {}
  if (token.admin === true || token.testador === true) return { ok: true, jaTinhaAcesso: true }

  if (await bloqueadoPorTentativas(uid)) {
    throw new HttpsError('resource-exhausted', 'Muitas tentativas. Tente de novo em uma hora.')
  }

  const codigo = String(request.data?.codigo || '').toUpperCase().replace(/\s+/g, '').slice(0, 20)
  const falhar = async (mensagem) => {
    await registrarFalhaConvite(uid)
    throw new HttpsError('not-found', mensagem)
  }
  if (!FORMATO_CONVITE.test(codigo)) await falhar('Código inválido. Confira e tente de novo.')

  const ref = db.collection('convites').doc(codigo)
  let motivo = null
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const c = snap.exists ? snap.data() : null
    if (!c || c.ativo === false) { motivo = 'Código inválido. Confira e tente de novo.'; return }
    if (c.expiraEm && Date.now() > Number(c.expiraEm)) { motivo = 'Este código expirou.'; return }
    if (c.usadoPor?.[uid]) return // mesma conta usando de novo: não gasta outro uso
    if (Number(c.usos || 0) >= Number(c.limite || 1)) { motivo = 'Este código já atingiu o limite de usos.'; return }
    tx.update(ref, { usos: Number(c.usos || 0) + 1, [`usadoPor.${uid}`]: Date.now() })
  })
  if (motivo) await falhar(motivo)

  const auth = getAuth()
  const usuario = await auth.getUser(uid)
  await auth.setCustomUserClaims(uid, { ...(usuario.customClaims || {}), testador: true })
  return { ok: true }
})

/* ------------------------------------------------------------------
 * Notas externas (OMDb): IMDb, Rotten Tomatoes, Metacritic e resumo de prêmios.
 * A chave fica aqui (segredo OMDB_KEY), nunca no navegador. Cache em
 * notas/{imdbId}: cada título consulta o OMDb no máximo 1×/semana, não importa
 * quantas pessoas o abram. Sem nota no OMDb também vai para o cache (1 dia).
 * Se o OMDb falhar, devolve o que estiver no cache, mesmo vencido.
 * ------------------------------------------------------------------ */
const CACHE_NOTAS_MS = 7 * 24 * 60 * 60 * 1000
const CACHE_SEM_NOTA_MS = 24 * 60 * 60 * 1000

function lerNotasOmdb(o) {
  const valor = (v) => (v && v !== 'N/A' ? String(v) : null)
  const fonte = (nome) => valor((o.Ratings || []).find((r) => r.Source === nome)?.Value)
  const votos = Number(String(o.imdbVotes || '').replace(/[^\d]/g, '')) || null
  const rt = fonte('Rotten Tomatoes') // "87%"
  const meta = fonte('Metacritic') // "74/100"
  return {
    imdb: valor(o.imdbRating),
    votosImdb: votos,
    rottenTomatoes: rt ? Number(rt.replace('%', '')) || null : null,
    metacritic: meta ? Number(meta.split('/')[0]) || null : null,
    premios: valor(o.Awards),
  }
}

const respostaNotas = (dados) => ({
  imdb: dados.imdb || null,
  votosImdb: dados.votosImdb || null,
  rottenTomatoes: dados.rottenTomatoes ?? null,
  metacritic: dados.metacritic ?? null,
  premios: dados.premios || null,
})

exports.notasOmdb = onCall({ ...REGION_OPTIONS, secrets: [OMDB_KEY] }, async (request) => {
  authRequired(request)
  const imdbId = String(request.data?.imdbId || '').trim()
  if (!/^tt\d{5,10}$/.test(imdbId)) throw new HttpsError('invalid-argument', 'Código do IMDb inválido.')

  const ref = db.collection('notas').doc(imdbId)
  const snap = await ref.get()
  const salvo = snap.exists ? snap.data() : null
  const validade = salvo?.semNota ? CACHE_SEM_NOTA_MS : CACHE_NOTAS_MS
  if (salvo && Date.now() - Number(salvo.atualizadoEm || 0) < validade) return respostaNotas(salvo)

  try {
    const r = await fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=${OMDB_KEY.value()}`)
    const o = await r.json()
    if (!r.ok || o.Response === 'False') {
      // título sem cadastro no OMDb: guarda isso por 1 dia para não perguntar de novo
      if (/not found|incorrect imdb id/i.test(String(o?.Error || ''))) {
        await ref.set({ semNota: true, atualizadoEm: Date.now() })
        return respostaNotas({})
      }
      throw new Error(o?.Error || `OMDb ${r.status}`)
    }
    const dados = lerNotasOmdb(o)
    await ref.set({ ...dados, atualizadoEm: Date.now() })
    return respostaNotas(dados)
  } catch (erro) {
    console.warn('[notasOmdb]', imdbId, erro?.message || erro)
    if (salvo) return respostaNotas(salvo) // vencido, mas melhor que nada
    return respostaNotas({})
  }
})

// vinculos/: espelho de dubladores/{id}.obras, mantido a cada gravação (ver vinculos.js)
require('./vinculos').registrar(exports, { db, REGION_OPTIONS })
require('./pluto').registrar(exports, { db, REGION_OPTIONS })
require('./notificacoes').registrar(exports, { db, REGION_OPTIONS })
require('./tunelErros').registrar(exports, { REGION_OPTIONS })
