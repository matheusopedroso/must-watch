const crypto = require('node:crypto')
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
const { PLANOS_VALIDOS, PLANO_PADRAO, esperaRestanteComMatriz, planoDoPedido } = require('./planos')
const { temAcesso } = require('./acesso')
const { defineSecret, defineString } = require('firebase-functions/params')

initializeApp()
const db = getFirestore()

const TRAKT_CLIENT_ID = defineSecret('TRAKT_CLIENT_ID')
const TRAKT_CLIENT_SECRET = defineSecret('TRAKT_CLIENT_SECRET')
const OMDB_KEY = defineSecret('OMDB_KEY')
const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app: o /find dos itens do Trakt sem código do TMDB
const TRAKT_SECRETS = [TRAKT_CLIENT_ID, TRAKT_CLIENT_SECRET]
const TRAKT_REDIRECT_URI = defineString('TRAKT_REDIRECT_URI', {
  default: 'https://southamerica-east1-filmtoday-1276.cloudfunctions.net/traktOAuthCallback',
})
const MUST_WATCH_ORIGIN = defineString('MUST_WATCH_ORIGIN', {
  default: 'https://mustwatch.com.br',
})

const {
  VERSAO: VERSAO_TRAKT,
  agruparHistorico,
  agruparProgresso,
  assinaturaProgresso,
  aplicarTerminados,
  completarComWatched,
  inicioDaBusca,
} = require('./traktHistorico')
const { buscarFindNoTmdb, criarRecuperador } = require('./idsExternos')

const REGION_OPTIONS = { region: 'southamerica-east1' }
const STATE_TTL_MS = 10 * 60 * 1000
const TRAKT_API = 'https://api.trakt.tv'
const TRAKT_AUTH = 'https://auth.trakt.tv'
// O Trakt fica atrás do Cloudflare, que bloqueia (HTTP 403) requisições sem um
// User-Agent identificável. O fetch do Node manda só "node", o que não basta.
const USER_AGENT = 'MustWatch/1.0 (+https://mustwatch.com.br)'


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

/* logado E com acesso ao beta (admin ou convite): para o que gasta cota de API ou trabalho */
function acessoRequired(request) {
  const uid = authRequired(request)
  if (!temAcesso(request.auth.token)) {
    throw new HttpsError('permission-denied', 'Sua conta ainda não tem acesso ao Must Watch.')
  }
  return uid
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
/* a conversão de data e a chave do episódio moram em traktHistorico.js, junto do resto da
   leitura do histórico */


/*
 * Limites do /sync/* do Trakt: 250 itens por página é o teto que ele aceita. 60 páginas
 * cobrem 15 mil reproduções — acima de qualquer conta real — e servem de freio para a
 * busca nunca girar sem fim se a paginação vier estranha.
 */
const LIMITE_PAGINA = 250
const MAX_PAGINAS = 60

/*
 * Percorre um endpoint do Trakt até o fim. Desde julho de 2026 o /sync/watched também é
 * paginado (antes vinha tudo de uma vez), então a mesma função serve para os dois.
 *
 * Para quando: o cabeçalho de total de páginas disser que acabou; a página vier vazia; ou,
 * sem o cabeçalho, vier uma página menor que o limite. O cabeçalho vem primeiro porque
 * página fora do intervalo às vezes devolve dados repetidos em vez de lista vazia.
 */
async function listarPaginado(uid, endpoint) {
  const resultados = []

  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina += 1) {
    const separador = endpoint.includes('?') ? '&' : '?'
    const resposta = await traktFetchAutenticado(uid, `${endpoint}${separador}page=${pagina}&limit=${LIMITE_PAGINA}`)
    if (resposta.conectado === false) return { resultados, conectado: false }

    const itens = Array.isArray(resposta.data) ? resposta.data : []
    if (!itens.length) break
    resultados.push(...itens)

    const totalPaginas = Number(resposta.headers?.get('x-pagination-page-count') || 0)
    if (totalPaginas) { if (pagina >= totalPaginas) break }
    else if (itens.length < LIMITE_PAGINA) break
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

/*
 * Os documentos que já existem. Na carga completa vale ler a coleção inteira; numa
 * sincronização comum, em que mudam dois ou três itens, ler a coleção toda custaria uma
 * leitura por documento à toa — então buscamos só os que vamos escrever.
 */
async function lerExistentes(colecao, ids, completo) {
  if (completo) {
    const snap = await colecao.get()
    return new Map(snap.docs.map((doc) => [doc.id, doc.data()]))
  }
  const mapa = new Map()
  for (let i = 0; i < ids.length; i += 300) {
    const refs = ids.slice(i, i + 300).map((id) => colecao.doc(id))
    if (!refs.length) continue
    for (const doc of await db.getAll(...refs)) if (doc.exists) mapa.set(doc.id, doc.data())
  }
  return mapa
}

/*
 * Traz o que foi assistido no Trakt para o histórico do app.
 *
 * A fonte é o /sync/history — o registro de reproduções, com a data exata de cada uma.
 * É o que o site do Trakt mostra em History, e é a ordem que a pessoa reconhece como certa.
 * O porquê de não ser mais o /sync/watched está em functions/traktHistorico.js.
 */
async function sincronizarHistorico(uid, { forcar = false, chaveTmdb = '' } = {}) {
  const vazio = { filmesImportados: 0, seriesImportadas: 0, episodiosImportados: 0 }
  const atividade = await atividadeTrakt(uid)
  if (atividade === null) return { conectado: false, ...vazio }

  const integracao = await obterIntegracao(uid)
  if (!forcar && integracao?.ultimaAtividade && integracao.ultimaAtividade === atividade) {
    const ultimaSincronizacao = Date.now()
    await integracaoRef(uid).set({ ultimaSincronizacao }, { merge: true })
    return { conectado: true, semMudancas: true, ultimaSincronizacao, ...vazio, alteracoes: 0 }
  }

  /*
   * Primeira vez (ou "forçar" no app): o histórico inteiro. Depois, só as reproduções
   * posteriores à última que já conhecemos — normalmente uma página só.
   */
  const desde = forcar ? null : inicioDaBusca(integracao?.ultimaReproducao)
  const caminho = desde ? `/sync/history?start_at=${encodeURIComponent(desde)}` : '/sync/history'
  const historico = await listarPaginado(uid, caminho)
  if (!historico.conectado) return { conectado: false, ...vazio }

  /*
   * Item sem o código do TMDB (só com o do IMDb/TVDB) era descartado ao agrupar: o /find completa
   * antes (functions/idsExternos.js). Sem a chave do TMDB, segue como antes.
   */
  const ids = chaveTmdb ? criarRecuperador(buscarFindNoTmdb(chaveTmdb)) : null
  if (ids) await ids.recuperar(historico.resultados)
  const agrupado = agruparHistorico(historico.resultados)

  /*
   * Só na carga completa: quem importou a coleção de outro serviço pode ter título marcado
   * como visto sem nenhuma reprodução registrada, e esses só existem no /sync/watched. Ele
   * entra apenas para ACRESCENTAR o que faltou — a data dele nunca sobrescreve a do
   * histórico (ver completarComWatched).
   */
  let semHistorico = 0
  if (!desde) {
    const filmesWatched = await listarPaginado(uid, '/sync/watched/movies')
    const seriesWatched = await listarPaginado(uid, '/sync/watched/shows')
    if (filmesWatched.conectado && seriesWatched.conectado) {
      if (ids) { await ids.recuperar(filmesWatched.resultados); await ids.recuperar(seriesWatched.resultados) }
      semHistorico = completarComWatched(agrupado, {
        filmesWatched: filmesWatched.resultados,
        seriesWatched: seriesWatched.resultados,
      })
    }
  }

  /*
   * O que está pela metade. Vem sempre inteiro (é uma lista curta, sem paginação), porque
   * ele não é cumulativo: o que foi terminado SAI da resposta, e um envio incremental
   * deixaria lixo para sempre no documento.
   */
  const playback = await traktFetchAutenticado(uid, '/sync/playback')
  if (ids && playback.conectado !== false) await ids.recuperar(playback.data)
  const doPlayback = playback.conectado === false ? null : agruparProgresso(playback.data)
  const progresso = doPlayback?.emProgresso || null
  // quem parou quase no fim entra no histórico como assistido, pelo mesmo caminho das reproduções
  const terminadosNoMeio = doPlayback ? aplicarTerminados(agrupado, doPlayback.terminados) : 0

  const historicoRef = db.collection(`usuarios/${uid}/historico`)
  const episodiosRef = db.collection(`usuarios/${uid}/episodiosVistos`)
  const idDe = (chave) => encodeURIComponent(chave)
  const idsHistorico = [
    ...[...agrupado.filmes.keys()].map((id) => idDe(`filme:${id}`)),
    ...[...agrupado.series.keys()].map((id) => idDe(`serie:${id}`)),
  ]
  const idsEpisodios = [...agrupado.episodios.keys()].map(idDe)
  const [historicoExistente, episodiosExistentes] = await Promise.all([
    lerExistentes(historicoRef, idsHistorico, !desde),
    lerExistentes(episodiosRef, idsEpisodios, !desde),
  ])

  const escritas = []
  const agora = Date.now()
  let filmesImportados = 0
  let seriesImportadas = 0
  let episodiosImportados = 0

  /*
   * Um título do histórico. Devolve a gravação a fazer, ou null quando não há o que mudar.
   * Lápide (tirado no app) só é desfeita se foi assistido DEPOIS de ter sido tirado.
   */
  function gravarTitulo({ chave, tipo, id, dados, quando }) {
    const docId = idDe(chave)
    let existente = historicoExistente.get(docId)
    if (existente?.removido) {
      if (quando <= Number(existente.atualizadoEm || 0)) return false
      existente = null // assistiu de novo depois de tirar: recria o item completo
    }
    if (existente) {
      if (Number(existente.ultimaAssistidaEm || 0) === quando) return false
      escritas.push({ ref: historicoRef.doc(docId), data: { ultimaAssistidaEm: quando, atualizadoEm: agora } })
      return false
    }
    escritas.push({
      ref: historicoRef.doc(docId),
      data: {
        chave,
        tipo,
        id,
        titulo: dados.titulo,
        ano: dados.ano,
        poster: null,
        nota: null,
        genero: null,
        imdb: dados.imdb,
        visto: 'antes',
        quando: null,
        notaUsuario: null,
        origem: 'trakt',
        // nunca Date.now() aqui: item sem data de verdade subia para o topo da lista
        ultimaAssistidaEm: quando,
        adicionado: quando,
        atualizadoEm: agora,
      },
    })
    return true
  }

  for (const [tmdbId, filme] of agrupado.filmes) {
    if (gravarTitulo({ chave: `filme:${tmdbId}`, tipo: 'filme', id: tmdbId, dados: filme, quando: filme.quando })) {
      filmesImportados += 1
    }
  }

  for (const [serieId, serie] of agrupado.series) {
    if (gravarTitulo({ chave: `serie:${serieId}`, tipo: 'serie', id: serieId, dados: serie, quando: serie.quando })) {
      seriesImportadas += 1
    }
  }

  for (const [chave, quando] of agrupado.episodios) {
    const docId = idDe(chave)
    const existente = episodiosExistentes.get(docId)
    // desmarcado no app (lápide): só volta se foi assistido de novo depois
    if (existente?.removido && quando <= Number(existente.atualizadoEm || 0)) continue
    if (existente && !existente.removido && Number(existente.quando || 0) === quando) continue
    escritas.push({ ref: episodiosRef.doc(docId), data: { chave, quando, atualizadoEm: agora } })
    episodiosImportados += 1
  }

  // `sinc` (hora do servidor): os aparelhos buscam só o que mudou; `removido: false` desfaz lápide
  const { FieldValue } = require('firebase-admin/firestore')
  for (let i = 0; i < escritas.length; i += 400) {
    const batch = db.batch()
    for (const escrita of escritas.slice(i, i + 400)) {
      batch.set(escrita.ref, { ...escrita.data, removido: false, sinc: FieldValue.serverTimestamp() }, { merge: true })
    }
    await batch.commit()
  }

  /*
   * Documento único, sobrescrito inteiro (ver agruparProgresso) — mas só quando MUDA. Antes
   * ele era regravado em toda sincronização, inclusive nas muitas em que o Trakt não tinha
   * nada novo. A comparação é por assinatura, guardada no documento de integração que já é
   * lido e gravado logo abaixo: nenhuma leitura a mais para poupar a gravação.
   */
  const assinatura = assinaturaProgresso(progresso)
  const playbackMudou = progresso !== null && assinatura !== integracao?.assinaturaPlayback
  if (playbackMudou) {
    await db.doc(`usuarios/${uid}/configuracoes/playback`).set({
      itens: progresso,
      atualizadoEm: Date.now(),
    })
  }

  const ultimaSincronizacao = Date.now()
  // a reprodução mais nova que já vimos: é o ponto de partida da próxima sincronização
  const ultimaReproducao = Math.max(Number(integracao?.ultimaReproducao || 0), agrupado.maisRecente)
  await integracaoRef(uid).set({
    ultimaSincronizacao,
    ultimaAtividade: atividade,
    ultimaReproducao,
    ...(progresso !== null ? { assinaturaPlayback: assinatura } : {}),
    atualizadoEm: ultimaSincronizacao,
  }, { merge: true })

  return {
    conectado: true,
    ultimaSincronizacao,
    filmesImportados,
    seriesImportadas,
    episodiosImportados,
    alteracoes: escritas.length,
    reproducoes: historico.resultados.length,
    semHistorico,
    // itens que vieram sem o código do TMDB: quantos o /find achou e quantos ficaram de fora
    semCodigoTmdb: ids ? ids.resumo() : null,
    emProgresso: progresso ? Object.keys(progresso).length : 0,
    /*
     * A assinatura do que está pela metade. O app guarda a última que ele leu e só relê o
     * documento quando ela muda — inclusive quando quem mudou foi OUTRO aparelho, caso em que
     * `playbackMudou` seria falso aqui e o app ficaria com dado velho.
     */
    assinaturaPlayback: progresso !== null ? assinatura : null,
    playbackMudou,
    terminadosNoMeio,
    versao: VERSAO_TRAKT, // ausente = a função no ar ainda é a antiga
  }
}

/*
 * Sonda do admin: mostra lado a lado o que o Trakt devolve e o que está gravado, para a
 * conta de quem chamou. Não escreve nada.
 *
 * Existe porque "a ordem está errada" tem três causas possíveis — a função publicada é
 * antiga, o Trakt mandou datas ruins, ou a gravação não bateu — e de fora elas são
 * indistinguíveis. Aqui as três aparecem na mesma tela.
 */
async function diagnosticoTrakt(uid) {
  const integracao = await obterIntegracao(uid)

  const historico = await traktFetchAutenticado(uid, '/sync/history?page=1&limit=20')
  if (historico.conectado === false) return { versao: VERSAO_TRAKT, conectado: false }
  const playback = await traktFetchAutenticado(uid, '/sync/playback')

  const entradas = Array.isArray(historico.data) ? historico.data : []
  const nomeDe = (e) => (e.type === 'movie'
    ? e?.movie?.title
    : `${e?.show?.title} · T${e?.episode?.season}E${e?.episode?.number}`)
  const chaveDe = (e) => (e.type === 'movie'
    ? `filme:${e?.movie?.ids?.tmdb}`
    : `serie:${e?.show?.ids?.tmdb}`)

  // o que está gravado para esses mesmos títulos
  const chaves = [...new Set(entradas.map(chaveDe))].slice(0, 20)
  const colecao = db.collection(`usuarios/${uid}/historico`)
  const docs = chaves.length ? await db.getAll(...chaves.map((c) => colecao.doc(encodeURIComponent(c)))) : []
  const gravado = new Map(docs.filter((d) => d.exists).map((d) => [decodeURIComponent(d.id), d.data()]))

  return {
    versao: VERSAO_TRAKT,
    conectado: true,
    integracao: {
      ultimaSincronizacao: integracao?.ultimaSincronizacao || null,
      ultimaReproducao: integracao?.ultimaReproducao || null,
      temMarcaDeAtividade: Boolean(integracao?.ultimaAtividade),
    },
    // na ordem exata em que o Trakt mandou (ele manda do mais novo para o mais antigo)
    historico: entradas.map((e) => {
      const chave = chaveDe(e)
      const d = gravado.get(chave) || null
      return {
        tipo: e.type,
        titulo: nomeDe(e),
        chave,
        traktEm: e.watched_at || null,
        gravadoEm: d?.ultimaAssistidaEm ? new Date(d.ultimaAssistidaEm).toISOString() : null,
        adicionadoEm: d?.adicionado ? new Date(d.adicionado).toISOString() : null,
        origem: d?.origem || (d ? 'sem origem' : 'não está gravado'),
      }
    }),
    playback: (Array.isArray(playback.data) ? playback.data : []).map((e) => ({
      tipo: e.type,
      titulo: nomeDe(e),
      progresso: Math.round(Number(e.progress || 0)),
      pausadoEm: e.paused_at || null,
    })),
  }
}

exports.traktAuthStart = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = acessoRequired(request)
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

exports.traktSync = onCall({ ...REGION_OPTIONS, secrets: [...TRAKT_SECRETS, TMDB_KEY], timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const uid = acessoRequired(request)
  /*
   * Frequência por plano (functions/planos.js). A verificação é AQUI, não no app: cada
   * sincronização gasta chamadas ao Trakt, leitura e gravação no Firestore e tempo de
   * function — é custo de verdade, e cliente não decide isso.
   */
  const plano = planoDoPedido(request)
  const integracaoAtual = await obterIntegracao(uid)
  const { espera, minutos } = await esperaRestanteComMatriz(db, plano, integracaoAtual?.ultimaSincronizacao)
  if (espera > 0) {
    throw new HttpsError(
      'resource-exhausted',
      `No seu plano dá para sincronizar a cada ${minutos} minutos. Tente de novo em ${espera} ${espera === 1 ? 'minuto' : 'minutos'}.`,
      { espera, plano, minutos },
    )
  }
  try {
    const resultado = await sincronizarHistorico(uid, { forcar: request.data?.forcar === true, chaveTmdb: TMDB_KEY.value() })
    // quanto o /find está valendo (Cloud Logging): itens que antes eram descartados
    const ids = resultado.semCodigoTmdb
    if (ids?.recuperados || ids?.semCodigo) console.info(`[trakt] sem código do TMDB: ${ids.recuperados} achados pelo IMDb/TVDB, ${ids.semCodigo} de fora (${ids.consultas} consultas)`)
    /*
     * De quanto em quanto tempo ESTE plano pode sincronizar. Vai na resposta para o app não
     * precisar adivinhar: sem isso ele usava um mínimo fixo de 5 minutos e, em um plano de
     * 60, chamava a função onze vezes por hora só para ouvir "ainda não".
     */
    return { ...resultado, minutosEntreSincronizacoes: minutos }
  } catch (error) {
    throw paraHttpsError(error, 'sincronizar o histórico do Trakt')
  }
})

// admin: a sonda acima, só para a conta de quem chama. Não escreve nada.
exports.traktDiagnostico = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS, timeoutSeconds: 120 }, async (request) => {
  const uid = authRequired(request)
  if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin pode ver o diagnóstico.')
  try {
    return await diagnosticoTrakt(uid)
  } catch (error) {
    throw paraHttpsError(error, 'ler o diagnóstico do Trakt')
  }
})

exports.traktSetWatched = onCall({ ...REGION_OPTIONS, secrets: TRAKT_SECRETS }, async (request) => {
  const uid = acessoRequired(request)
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
  // o editor também lê a wiki (só leitura: gravar passa por salvarDublagemEditor, em editores.js)
  if (request.auth?.token?.admin !== true) {
    // editor desligado perde na hora (a claim só sai do token na próxima renovação)
    const ativo = request.auth?.token?.editor === true && (await db.doc(`editores/${request.auth.uid}`).get()).data()?.ativo === true
    if (!ativo) throw new HttpsError('permission-denied', 'Só administradores e editores podem importar dublagens.')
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

  /*
   * O áudio de uma amostra de voz (quadro "Amostras de Voz" da página do dublador): o servidor de
   * arquivos da Fandom não libera o navegador de outro site (CORS) e recusa quem não vem da própria
   * wiki, então só o admin baixa por aqui, com a wiki como origem. Só arquivos de áudio da Dublagem
   * Wiki, até 3 MB. → { base64, tipo }; quem converte para mp3 e guarda é o app
   * (components/pessoa/ModalAmostrasVoz.vue → "Puxar da Dublagem Wiki").
   */
  if (acao === 'audio') {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    const arquivo = String(request.data?.arquivo || '').trim().replace(/^(Arquivo|File):/i, '').slice(0, 300)
    if (!/\.(ogg|oga|mp3|wav|m4a|flac|opus)$/i.test(arquivo)) throw new HttpsError('invalid-argument', 'Arquivo de áudio inválido.')
    const dados = await consultarDublagemWiki({ action: 'query', titles: `File:${arquivo}`, prop: 'imageinfo', iiprop: 'url|size' })
    const info = Object.values(dados?.query?.pages || {})[0]?.imageinfo?.[0]
    const url = info?.url ? new URL(info.url) : null
    if (!url || url.hostname !== 'static.wikia.nocookie.net' || !url.pathname.startsWith('/dublagem/')) throw new HttpsError('not-found', 'O arquivo não está na wiki.')
    if (Number(info.size) > 3 * 1024 * 1024) throw new HttpsError('invalid-argument', 'Áudio grande demais (até 3 MB).')
    let resposta
    try {
      resposta = await fetch(url, {
        headers: { 'user-agent': USER_AGENT, referer: 'https://dublagem.fandom.com/', accept: 'audio/*,application/ogg,*/*' },
        signal: AbortSignal.timeout(20_000),
      })
    } catch (erro) {
      console.error('[dublagemWiki] falha ao baixar o áudio:', erro?.message || erro)
      throw new HttpsError('unavailable', 'Não foi possível baixar o áudio da wiki.')
    }
    const tipo = String(resposta.headers.get('content-type') || '')
    if (!resposta.ok || !/^(audio\/|application\/ogg)/i.test(tipo)) {
      console.error('[dublagemWiki] áudio recusado', resposta.status, tipo, resposta.headers.get('cf-ray'))
      throw new HttpsError('unavailable', `A wiki respondeu ${resposta.status} ao baixar o áudio.`)
    }
    const bytes = Buffer.from(await resposta.arrayBuffer())
    if (bytes.length > 3 * 1024 * 1024) throw new HttpsError('invalid-argument', 'Áudio grande demais (até 3 MB).')
    return { base64: bytes.toString('base64'), tipo }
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

/*
 * Admin: define o plano de uma conta pelo e-mail.
 *
 * O plano é uma custom claim, então só o Admin SDK escreve — é isso que impede alguém de se
 * promover mexendo no próprio documento. Enquanto não houver cobrança de verdade, é por aqui
 * que se dá e tira Pro/Cinéfilo (para testar, e para os primeiros assinantes na mão). Quando
 * entrar pagamento, o webhook da cobrança chama a mesma função daqui, e mais nada muda.
 *
 * A claim entra no token da pessoa na PRÓXIMA renovação (até uma hora) ou assim que o app
 * pedir o token com força — por isso o app tem o "Atualizar conta".
 */
exports.definirPlano = onCall(REGION_OPTIONS, async (request) => {
  authRequired(request)
  if (request.auth?.token?.admin !== true) {
    throw new HttpsError('permission-denied', 'Só o admin define planos.')
  }

  const email = String(request.data?.email || '').trim().toLowerCase().slice(0, 200)
  const plano = String(request.data?.plano || '').trim()
  if (!email) throw new HttpsError('invalid-argument', 'Informe o e-mail da conta.')
  if (!PLANOS_VALIDOS.includes(plano)) {
    throw new HttpsError('invalid-argument', `Plano inválido. Use: ${PLANOS_VALIDOS.join(', ')}.`)
  }

  const auth = getAuth()
  let usuario
  try {
    usuario = await auth.getUserByEmail(email)
  } catch {
    throw new HttpsError('not-found', 'Nenhuma conta com esse e-mail.')
  }

  const claims = { ...(usuario.customClaims || {}) }
  // grátis é a ausência de claim: não deixa lixo no token de quem cancelou
  if (plano === PLANO_PADRAO) delete claims.plano
  else claims.plano = plano
  await auth.setCustomUserClaims(usuario.uid, claims)
  return { ok: true, uid: usuario.uid, email, plano }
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
  acessoRequired(request)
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
require('./avisosAdmin').registrar(exports, { db, REGION_OPTIONS })
// Lista de espera: aprovar o pedido feito com a conta Google libera o acesso direto nela (listaEspera.js)
require('./listaEspera').registrar(exports, { db, REGION_OPTIONS })
require('./resumoAdmin').registrar(exports, { db, REGION_OPTIONS })
require('./atoresEmAlta').registrar(exports, { db, REGION_OPTIONS })
require('./trailerDublado').registrar(exports, { db, REGION_OPTIONS })
require('./falecimentos').registrar(exports, { db, REGION_OPTIONS })
require('./tunelErros').registrar(exports, { REGION_OPTIONS })
require('./previaLink').registrar(exports, { db, REGION_OPTIONS })
require('./mapaDoSite').registrar(exports, { db, REGION_OPTIONS })
require('./imagemProxy').registrar(exports, { REGION_OPTIONS })
require('./premios').registrar(exports, { REGION_OPTIONS })
require('./convites').registrar(exports, { db, REGION_OPTIONS })
require('./testadores').registrar(exports, { db, REGION_OPTIONS })
require('./editores').registrar(exports, { db, REGION_OPTIONS })
// amostras de voz do dublador (YouTube): admin e editores, pelo servidor
require('./amostrasVoz').registrar(exports, { db, REGION_OPTIONS })
// restaurar o índice dos dubladores pela cópia de domingo (o `obras: {}` de 27/10): só o admin
require('./restaurarIndice').registrar(exports, { db, REGION_OPTIONS })
require('./foco').registrar(exports, { db, REGION_OPTIONS })
require('./demandaDublagem').registrar(exports, { db, REGION_OPTIONS })
require('./copiaSeguranca').registrar(exports, { db, REGION_OPTIONS })
require('./pendencias').registrar(exports, { db, REGION_OPTIONS })
// as notas do IMDb de cada episódio (plano pago), com a mesma chave do OMDb das notas acima
require('./notasEpisodios').registrar(exports, { db, REGION_OPTIONS, OMDB_KEY })
// o addon de catálogos para o Stremio e o Nuvio (Configurações → Conectar, plano pago)
require('./addon').registrar(exports, { db, REGION_OPTIONS, TMDB_KEY })
// "Onde assistir" com link direto, preço, dublagem e saída do catálogo (Streaming Availability)
require('./streamingLinks').registrar(exports, { db, REGION_OPTIONS })
// "Saindo do streaming" da Início: as saídas dos catálogos do Brasil, toda segunda
require('./saindoDoStreaming').registrar(exports, { db, REGION_OPTIONS })
// a ficha do DubLanet pelo link do tópico (importar dublagem → colar o link)
require('./dublanet').registrar(exports, { REGION_OPTIONS })
