/*
 * Trakt: conectar a conta (OAuth), importar o histórico e o progresso, marcar como visto e desconectar.
 *   traktAuthStart → (o Trakt volta em) traktOAuthCallback → traktStatus, traktSync, traktSetWatched,
 *   traktDisconnect; traktDiagnostico só para o admin (só lê). As regras do histórico: traktHistorico.js.
 * Os tokens ficam em usuarios/{uid}/integracoes/trakt; o estado do OAuth, em traktOAuthStates/{state}.
 * Registrado pelo index.js (registrar), com o Firestore e a chave do TMDB.
 */
const crypto = require('node:crypto')
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
const { defineSecret, defineString } = require('firebase-functions/params')
const { esperaRestanteComMatriz, planoDoPedido } = require('./planos')
const { USER_AGENT, adminRequired, authRequired, acessoRequired } = require('./comum')
const {
  VERSAO: VERSAO_TRAKT,
  agruparHistorico,
  juntarReproducoes,
  agruparProgresso,
  assinaturaProgresso,
  aplicarTerminados,
  completarComWatched,
  inicioDaBusca,
} = require('./traktHistorico')
const { buscarFindNoTmdb, criarRecuperador } = require('./idsExternos')

const TRAKT_CLIENT_ID = defineSecret('TRAKT_CLIENT_ID')
const TRAKT_CLIENT_SECRET = defineSecret('TRAKT_CLIENT_SECRET')
const TRAKT_SECRETS = [TRAKT_CLIENT_ID, TRAKT_CLIENT_SECRET]
const TRAKT_REDIRECT_URI = defineString('TRAKT_REDIRECT_URI', {
  default: 'https://southamerica-east1-filmtoday-1276.cloudfunctions.net/traktOAuthCallback',
})
const MUST_WATCH_ORIGIN = defineString('MUST_WATCH_ORIGIN', {
  default: 'https://mustwatch.com.br',
})

const STATE_TTL_MS = 10 * 60 * 1000
const TRAKT_API = 'https://api.trakt.tv'
const TRAKT_AUTH = 'https://auth.trakt.tv'

let db // o Firestore, que chega pelo registrar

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
/*
 * VERSAO_HISTORICO: sobe quando a leitura passa a guardar algo novo do que já foi visto (2: todas
 * as reproduções de cada filme, nov/2026; 3: os episódios das séries que só existem no /sync/watched,
 * nov/2026). Quem está numa versão anterior relê o histórico inteiro uma vez, na próxima
 * sincronização — só o que faltava ganha gravação.
 */
const VERSAO_HISTORICO = 3

async function sincronizarHistorico(uid, { forcar: forcarPedido = false, chaveTmdb = '' } = {}) {
  const vazio = { filmesImportados: 0, seriesImportadas: 0, episodiosImportados: 0 }
  const atividade = await atividadeTrakt(uid)
  if (atividade === null) return { conectado: false, ...vazio }

  const integracao = await obterIntegracao(uid)
  const forcar = forcarPedido || Number(integracao?.versaoHistorico || 1) < VERSAO_HISTORICO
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
    // filme: todas as reproduções (as já gravadas + as desta busca, que pode ser só das novas)
    const reproducoes = tipo === 'filme' ? juntarReproducoes(existente?.reproducoesTrakt, dados.reproducoes) : null
    if (existente) {
      const novasReproducoes = reproducoes && reproducoes.length !== (existente.reproducoesTrakt || []).length
      if (Number(existente.ultimaAssistidaEm || 0) === quando && !novasReproducoes) return false
      escritas.push({
        ref: historicoRef.doc(docId),
        data: { ultimaAssistidaEm: quando, ...(novasReproducoes ? { reproducoesTrakt: reproducoes } : {}), atualizadoEm: agora },
      })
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
        ...(reproducoes?.length ? { reproducoesTrakt: reproducoes } : {}),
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
    versaoHistorico: VERSAO_HISTORICO,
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

function registrar(exports, { db: banco, REGION_OPTIONS, TMDB_KEY }) {
  db = banco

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
    const uid = adminRequired(request, 'Só o admin pode ver o diagnóstico.')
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
}

module.exports = { registrar }
