const crypto = require('node:crypto')
const { initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
const { defineSecret, defineString } = require('firebase-functions/params')

initializeApp()
const db = getFirestore()

const TRAKT_CLIENT_ID = defineSecret('TRAKT_CLIENT_ID')
const TRAKT_CLIENT_SECRET = defineSecret('TRAKT_CLIENT_SECRET')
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


function authRequired(request) {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'É necessário estar autenticado no Firebase.')
  }
  return request.auth.uid
}

function traktHeaders() {
  return {
    accept: 'application/json',
    'content-type': 'application/json',
    'user-agent': 'MustWatch/1.0.0 (+https://mustwatch-app.web.app)',
    'trakt-api-version': '2',
    'trakt-api-key': TRAKT_CLIENT_ID.value(),
  }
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

  if (!response.ok) {
    const detalhe = data?.error_description || data?.error || data?.message || texto
    const erro = new Error(`Trakt ${response.status}${detalhe ? `: ${detalhe}` : ''}`)
    erro.status = response.status
    erro.trakt = data
    throw erro
  }

  return { data, headers: response.headers }
}

async function trocarToken(body) {
  const response = await fetch(`${TRAKT_AUTH}/oauth/token`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'user-agent': 'MustWatch/1.0.0 (+https://mustwatch-app.web.app)',
      'trakt-api-version': '2',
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

  if (!response.ok) {
    const detalhe = data?.error_description || data?.error || texto
    const erro = new Error(`Trakt OAuth ${response.status}${detalhe ? `: ${detalhe}` : ''}`)
    erro.status = response.status
    erro.trakt = data
    throw erro
  }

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
      await ref.set({ refreshLockToken: null, refreshLockExpiraEm: 0 }, { merge: true })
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
function timestampMs(valor) {
  if (!valor) return Date.now()
  const ms = Date.parse(valor)
  return Number.isFinite(ms) ? ms : Date.now()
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
    const totalPaginas = Number(resposta.headers.get('x-pagination-page-count') || 1)
    if (pagina >= totalPaginas || paginaItens.length === 0) break
    pagina += 1
  }

  return { resultados, conectado: true }
}

async function sincronizarHistorico(uid) {
  const [filmesResposta, seriesResposta] = await Promise.all([
    listarTodosComToken(uid, '/users/me/watched/movies?extended=full'),
    listarTodosComToken(uid, '/users/me/watched/shows?extended=progress'),
  ])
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

  for (const linha of filmes) {
    const tmdbId = Number(linha?.movie?.ids?.tmdb || 0)
    if (!tmdbId) continue

    const chave = `filme:${tmdbId}`
    const docId = encodeURIComponent(chave)
    const quando = timestampMs(linha?.last_watched_at)
    const existente = historicoExistente.get(docId) || {}
    escritas.push({
      ref: historicoRef.doc(docId),
      data: {
        chave,
        tipo: 'filme',
        id: tmdbId,
        titulo: linha?.movie?.title || `Filme ${tmdbId}`,
        ano: Number(linha?.movie?.year || 0) || null,
        imdb: linha?.movie?.ids?.imdb || existente.imdb || null,
        origem: 'trakt',
        ultimaAssistidaEm: quando,
        adicionado: Number(existente?.adicionado || 0) || quando,
        atualizadoEm: Date.now(),
      },
    })
  }

  let episodiosImportados = 0
  let seriesImportadas = 0
  const serieDocs = new Set()

  for (const linha of series) {
    const serieId = Number(linha?.show?.ids?.tmdb || 0)
    if (!serieId) continue

    const serieChave = `serie:${serieId}`
    const serieDocId = encodeURIComponent(serieChave)
    const temporadas = Array.isArray(linha?.seasons) ? linha.seasons : []
    // O watched/shows do Trakt traz o momento mais recente no próprio item da série.
    // É essa data que deve comandar a ordenação do Continuar Assistindo.
    let ultimoQuando = timestampMs(linha?.last_watched_at)

    for (const temporada of temporadas) {
      const seasonNumber = Number(temporada?.number || 0)
      if (!seasonNumber) continue
      const episodios = Array.isArray(temporada?.episodes) ? temporada.episodes : []

      for (const episodio of episodios) {
        const episodeNumber = Number(episodio?.number || 0)
        if (!episodeNumber) continue
        const quando = timestampMs(episodio?.last_watched_at || episodio?.watched_at || linha?.last_watched_at)
        ultimoQuando = Math.max(ultimoQuando, quando)
        const chave = chaveEpisodio(serieId, seasonNumber, episodeNumber)
        const docId = encodeURIComponent(chave)
        const existente = episodiosExistentes.get(docId)
        const remotoQuando = Number(existente?.quando || 0)
        if (quando <= remotoQuando) continue

        escritas.push({
          ref: episodiosRef.doc(docId),
          data: {
            chave,
            quando,
            atualizadoEm: Date.now(),
          },
        })
        episodiosImportados += 1
      }
    }

    if (ultimoQuando) {
      const existente = historicoExistente.get(serieDocId) || {}
      escritas.push({
        ref: historicoRef.doc(serieDocId),
        data: {
          chave: serieChave,
          tipo: 'serie',
          id: serieId,
          titulo: linha?.show?.title || existente.titulo || `Série ${serieId}`,
          ano: Number(linha?.show?.year || existente.ano || 0) || null,
          imdb: linha?.show?.ids?.imdb || existente.imdb || null,
          origem: 'trakt',
          ultimaAssistidaEm: ultimoQuando,
          adicionado: Number(existente?.adicionado || 0) || ultimoQuando,
          atualizadoEm: Date.now(),
        },
      })
      serieDocs.add(serieDocId)
      if (!historicoExistente.has(serieDocId)) seriesImportadas += 1
    }
  }

  for (let i = 0; i < escritas.length; i += 400) {
    const batch = db.batch()
    const parte = escritas.slice(i, i + 400)
    for (const escrita of parte) batch.set(escrita.ref, escrita.data, { merge: true })
    await batch.commit()
  }

  const ultimaSincronizacao = Date.now()
  await integracaoRef(uid).set({ ultimaSincronizacao, atualizadoEm: ultimaSincronizacao }, { merge: true })

  return {
    conectado: true,
    ultimaSincronizacao,
    filmesImportados: filmes.length,
    seriesImportadas,
    episodiosImportados,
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
    }, { merge: true })

    return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=connected`)
  } catch (error) {
    console.error('[Must Watch] Falha no callback do Trakt:', error)
    return res.redirect(`${MUST_WATCH_ORIGIN.value()}/ajustes?trakt=error&motivo=Falha%20ao%20autorizar`)
  }
})

exports.traktStatus = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  try {
    const integracao = await obterIntegracao(uid)
    if (!integracao?.refreshToken) return { conectado: false }

    const resposta = await traktFetchAutenticado(uid, '/users/settings')
    if (resposta.conectado === false) return { conectado: false }

    const atualizada = await obterIntegracao(uid)
    return {
      conectado: true,
      ultimaSincronizacao: atualizada?.ultimaSincronizacao || null,
    }
  } catch (error) {
    console.error('[Must Watch] Falha ao consultar status do Trakt:', error)
    if (error?.trakt?.error === 'invalid_grant') {
      throw new HttpsError('unauthenticated', 'A autorização do Trakt expirou. Conecte a conta novamente.')
    }
    throw new HttpsError('internal', 'Não foi possível verificar a conexão com o Trakt.')
  }
})

exports.traktSync = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  try {
    return await sincronizarHistorico(uid)
  } catch (error) {
    console.error('[Must Watch] Falha ao sincronizar Trakt:', error)
    if (error?.status === 401 || error?.trakt?.error === 'invalid_grant') {
      throw new HttpsError('unauthenticated', 'A autorização do Trakt expirou. Conecte a conta novamente.')
    }
    if (error?.status === 403) {
      throw new HttpsError('failed-precondition', 'O Trakt bloqueou a requisição (HTTP 403). A autenticação está válida, mas a API não aceitou a chamada.')
    }
    throw new HttpsError('internal', 'Não foi possível sincronizar o histórico do Trakt.')
  }
})

exports.traktSetWatched = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  const data = request.data || {}
  const token = await obterTokenValido(uid)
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
  } else {
    throw new HttpsError('invalid-argument', 'Dados insuficientes para sincronizar esse item com o Trakt.')
  }

  if (!visto) endpoint = '/sync/history/remove'

  try {
    await traktFetchAutenticado(uid, endpoint, { method: 'POST', body })
    return { conectado: true }
  } catch (error) {
    console.error('[Must Watch] Falha ao atualizar histórico no Trakt:', error)
    if (error?.status === 401 || error?.trakt?.error === 'invalid_grant') {
      throw new HttpsError('unauthenticated', 'A autorização do Trakt expirou. Conecte a conta novamente.')
    }
    if (error?.status === 403) {
      throw new HttpsError('failed-precondition', 'O Trakt bloqueou a requisição (HTTP 403). A autenticação está válida, mas a API não aceitou a chamada.')
    }
    throw new HttpsError('internal', 'Não foi possível atualizar o histórico no Trakt.')
  }
})

exports.traktDisconnect = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = authRequired(request)
  await integracaoRef(uid).delete()
  return { conectado: false }
})
