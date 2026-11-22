/*
 * O addon do Must Watch para o Stremio e o Nuvio (Configurações → Conectar). Recurso pago
 * ('conectarApps', src/utils/planos.js): o "Quero ver", o "Continuar assistindo" e as listas da
 * pessoa aparecem como catálogos dentro desses apps.
 *
 * SÓ CATÁLOGO. O Must Watch não oferece fontes, vídeos nem legendas. Os títulos vão com o código
 * do IMDb (tt…), que é o que os dois apps usam para abrir a página do título; título sem IMDb fica
 * de fora (lá ele não abriria).
 *
 * "TERMINOU?": o manifesto também declara "stream", mas a resposta é SEMPRE vazia ({ streams: [] }).
 * É só o aviso: quando a pessoa abre um filme ou episódio para assistir, o app pede as fontes a
 * todos os addons — e aqui isso vira um "começou" em usuarios/{uid}/configuracoes/addon →
 * comecados.{chave}. A Início pergunta depois se ela terminou (components/TerminouFora.vue).
 *
 * ENDEREÇO PESSOAL: https://mustwatch.com.br/addon/{token}/manifest.json. O token é aleatório
 * (addonTokens/{token} → { uid }); só as funções leem essa coleção. Quem gera e troca é a função
 * addonLink, e o app guarda o endereço em usuarios/{uid}/configuracoes/addon. Trocar o link
 * apaga o antigo: quem o tiver passa a receber 404.
 *
 * Rotas (Hosting /addon/** → addon):
 *   /addon/{token}/manifest.json
 *   /addon/{token}/catalog/{movie|series}/{catálogo}.json            (mw-quero-ver, mw-continuar, mw-lista-{id})
 *   /addon/{token}/catalog/{movie|series}/{catálogo}/skip=100.json   (as páginas seguintes, de 100)
 *   /addon/{token}/stream/{movie|series}/{tt…|tt…:temporada:episódio}.json   (o "começou"; nenhuma fonte)
 *
 * CUSTO: as respostas saem com 10 min de cache (CDN do Hosting e os próprios apps). Por resposta:
 * 1 leitura do token + 1 da lista (ou as listas, no manifesto, ou até 150 episódios vistos no
 * Continuar) + 1 consulta ao Auth (o plano, com cache de 10 min na instância). Título sem IMDb
 * guardado pergunta ao TMDB (até 40 por resposta, com cache na instância). O "começou": 1 leitura do
 * token + 1 gravação (no máximo 1 a cada 30 min pelo mesmo título, por instância) + 1 consulta ao
 * TMDB (/find, com cache), sem cache de CDN — senão o pedido não chegaria aqui.
 *
 * Testes em tests/addon.test.mjs (a parte pura: rota, manifesto, metas e a fila do Continuar).
 */
const crypto = require('node:crypto')

const SITE = 'https://mustwatch.com.br' // o mesmo de src/utils/dominio.js
const TMDB_API = 'https://api.themoviedb.org/3'
const POSTER = 'https://image.tmdb.org/t/p/w342'
const RECURSO = 'conectarApps'
const POR_PAGINA = 100
const MAX_LISTAS = 12
const MAX_CONSULTAS_TMDB = 40
const EPISODIOS_LIDOS = 150
const MAX_CONTINUAR = 40
const CACHE = 'public, max-age=600, s-maxage=600'
const INTERVALO_COMECOU = 30 * 60_000
const TIPO_STREMIO = { filme: 'movie', serie: 'series' }

const tokenValido = (t) => /^[A-Za-z0-9_-]{24,64}$/.test(String(t || ''))
const imdbValido = (id) => /^tt\d{5,10}$/.test(String(id || ''))
const novoToken = () => crypto.randomBytes(24).toString('base64url') // 32 caracteres

/* /addon/{token}/manifest.json · /addon/{token}/catalog/{tipo}/{id}[/skip=N].json → rota, ou null */
function lerRota(caminho) {
  const partes = String(caminho || '').split('/').filter(Boolean)
  if (partes[0] === 'addon') partes.shift()
  const [token, recurso, ...resto] = partes
  if (!tokenValido(token)) return null
  if (recurso === 'manifest.json' && !resto.length) return { token, recurso: 'manifest' }
  if (recurso === 'stream' && resto.length === 2) {
    const tipo = resto[0]
    const m = /^(tt\d{5,10})(?::(\d{1,4}):(\d{1,5}))?\.json$/.exec(decodeURIComponent(resto[1]))
    if (!m || !Object.values(TIPO_STREMIO).includes(tipo) || (tipo === 'series') !== Boolean(m[2])) return null
    return { token, recurso: 'stream', tipo, imdb: m[1], ...(m[2] ? { temporada: Number(m[2]), episodio: Number(m[3]) } : {}) }
  }
  if (recurso !== 'catalog' || resto.length < 2 || resto.length > 3) return null
  const tipo = resto[0]
  if (!Object.values(TIPO_STREMIO).includes(tipo)) return null
  const ultimo = decodeURIComponent(resto[resto.length - 1]).replace(/\.json$/, '')
  const id = resto.length === 3 ? decodeURIComponent(resto[1]) : ultimo
  const skip = resto.length === 3 ? Number(new URLSearchParams(ultimo).get('skip')) || 0 : 0
  if (!/^mw-[\w-]{1,80}$/.test(id)) return null
  return { token, recurso: 'catalog', tipo, id, skip: Math.max(0, Math.floor(skip)) }
}

/* versão do manifesto: muda quando os catálogos mudam (lista nova, renomeada), para os apps atualizarem */
function versaoDe(catalogos) {
  const texto = catalogos.map((c) => `${c.type}:${c.id}:${c.name}`).join('|')
  const n = Number.parseInt(crypto.createHash('sha1').update(texto).digest('hex').slice(0, 6), 16) % 100000
  return `2.${n}.0` // 2: entrou o "stream" (o "começou"); os apps reinstalam o manifesto novo
}

const temDoTipo = (itens, tipo) => (Array.isArray(itens) ? itens : []).some((i) => i?.tipo === tipo)
const catalogo = (type, id, name) => ({ type, id, name, extra: [{ name: 'skip', isRequired: false }] })

/*
 * { queroVer: [itens], listas: [{ id, nome, itens }], ativo } → manifesto.
 * Cada lista vira um catálogo por tipo que ela tem (filmes e séries separados: é como os apps
 * mostram). O Continuar assistindo entra sempre (o app não sabe sem ler os episódios).
 */
function manifestoDe({ queroVer = [], listas = [], ativo = true } = {}) {
  const catalogos = []
  if (ativo) {
    for (const [tipo, type] of Object.entries(TIPO_STREMIO)) {
      if (temDoTipo(queroVer, tipo)) catalogos.push(catalogo(type, 'mw-quero-ver', 'Quero ver'))
    }
    catalogos.push(catalogo('series', 'mw-continuar', 'Continuar assistindo'))
    for (const lista of listas.slice(0, MAX_LISTAS)) {
      const nome = String(lista?.nome || '').trim().slice(0, 60)
      if (!lista?.id || !nome) continue
      for (const [tipo, type] of Object.entries(TIPO_STREMIO)) {
        if (temDoTipo(lista.itens, tipo)) catalogos.push(catalogo(type, `mw-lista-${lista.id}`, nome))
      }
    }
  }
  return {
    id: 'br.com.mustwatch.catalogos',
    version: versaoDe(catalogos),
    name: 'Must Watch',
    description: ativo
      ? 'Seu Quero ver, o Continuar assistindo e as suas listas do Must Watch. Só catálogo: nenhum vídeo. Quando você abre um título, o Must Watch anota para perguntar depois se você terminou.'
      : 'Os catálogos do Must Watch fazem parte do plano Pro. Veja em mustwatch.com.br → Configurações → Conectar.',
    logo: `${SITE}/icon-512.png`,
    // stream: sempre vazio, só o aviso do "começou" (ver o topo do arquivo)
    resources: ativo ? ['catalog', { name: 'stream', types: ['movie', 'series'], idPrefixes: ['tt'] }] : ['catalog'],
    types: ['movie', 'series'],
    idPrefixes: ['tt'],
    catalogs: catalogos,
    behaviorHints: { configurable: false, configurationRequired: false },
  }
}

/* os itens de uma lista do tipo pedido, do mais novo para o mais antigo, na página pedida */
function paginaDe(itens, tipo, skip = 0) {
  return (Array.isArray(itens) ? itens : [])
    .filter((i) => i?.tipo === tipo && i?.id)
    .sort((a, b) => Number(b.adicionado || 0) - Number(a.adicionado || 0))
    .slice(skip, skip + POR_PAGINA)
}

/* item (entrada da lista ou título do TMDB resolvido) + IMDb → a prévia que o app desenha */
function metaDe(item, imdb, type) {
  if (!imdbValido(imdb)) return null
  return {
    id: imdb,
    type,
    name: String(item?.titulo || '').slice(0, 200) || imdb,
    ...(item?.poster ? { poster: `${POSTER}${item.poster}` } : {}),
    posterShape: 'poster',
    ...(item?.ano ? { releaseInfo: String(item.ano) } : {}),
  }
}

/* episódios vistos (documentos) → os ids das séries, da que teve episódio visto por último em diante */
function seriesDoContinuar(episodios = []) {
  const vistas = new Map()
  for (const ep of episodios) {
    if (!ep || ep.removido) continue
    const m = /^serie:(\d+):s\d+e\d+$/.exec(String(ep.chave || ''))
    if (!m) continue
    const quando = Number(ep.quando || ep.atualizadoEm || 0)
    if (quando > (vistas.get(m[1]) || 0)) vistas.set(m[1], quando)
  }
  return [...vistas.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_CONTINUAR).map(([id]) => Number(id))
}

/* o "começou" de um filme ou episódio → a chave em comecados (sem ponto: vira caminho no Firestore) */
const chaveDoComecado = ({ tipo, id, temporada, episodio }) =>
  (tipo === 'serie' ? `serie:${id}:s${temporada}e${episodio}` : `filme:${id}`)

/* de qual app veio o pedido (o Nuvio se identifica no User-Agent; o resto é o Stremio) */
const appDoPedido = (userAgent = '') => (/nuvio/i.test(String(userAgent)) ? 'nuvio' : 'stremio')

/* a resposta do /find do TMDB → o título do Must Watch, ou null */
function tituloDoFind(resposta, tipo) {
  const r = (tipo === 'serie' ? resposta?.tv_results : resposta?.movie_results)?.[0]
  if (!r?.id) return null
  const data = r.first_air_date || r.release_date || ''
  return { id: Number(r.id), titulo: r.name || r.title || '', poster: r.poster_path || null, ano: data ? Number(data.slice(0, 4)) || null : null }
}

function registrar(exports, { db, REGION_OPTIONS, TMDB_KEY }) {
  const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
  const { getAuth } = require('firebase-admin/auth')
  const { usuarioTemAcesso } = require('./acesso')
  const { acessoRequired } = require('./comum')
  const { planoDoPedido } = require('./planos')

  /* ─── o plano libera? (a matriz do admin, com o padrão: só os planos pagos) ─── */
  let matriz = { em: 0, recursos: null }
  async function planoLibera(plano) {
    if (!matriz.recursos || Date.now() - matriz.em > 5 * 60_000) {
      let recursos = {}
      try {
        const snap = await db.collection('indices').doc('planos').get()
        recursos = (snap.exists && snap.data()?.recursos) || {}
      } catch {
        // sem o documento: vale o padrão abaixo
      }
      matriz = { em: Date.now(), recursos }
    }
    const linha = matriz.recursos?.[RECURSO]?.[plano]
    return typeof linha === 'boolean' ? linha : plano !== 'gratis'
  }

  /* o addon é chamado sem login: o plano vem das claims da conta dona do token */
  const contas = new Map() // uid → { em, liberado }
  async function contaLibera(uid) {
    const salvo = contas.get(uid)
    if (salvo && Date.now() - salvo.em < 10 * 60_000) return salvo.liberado
    let liberado = false
    try {
      const usuario = await getAuth().getUser(uid)
      const claims = usuario.customClaims || {}
      liberado = usuarioTemAcesso(usuario) && (await planoLibera(planoDoPedido({ auth: { token: claims } })))
    } catch {
      liberado = false // conta apagada
    }
    contas.set(uid, { em: Date.now(), liberado })
    return liberado
  }

  /* ─── TMDB: o IMDb (e, no Continuar, o nome e o pôster) ─── */
  const titulos = new Map() // "serie:123" → { titulo, poster, ano, imdb }
  async function tituloNoTmdb(tipo, id) {
    const chave = `${tipo}:${id}`
    if (titulos.has(chave)) return titulos.get(chave)
    const caminho = tipo === 'serie' ? `tv/${id}` : `movie/${id}`
    const url = `${TMDB_API}/${caminho}?api_key=${TMDB_KEY.value()}&language=pt-BR&append_to_response=external_ids`
    try {
      const r = await fetch(url)
      if (!r.ok) return null
      const d = await r.json()
      const data = d.first_air_date || d.release_date || ''
      const titulo = {
        titulo: d.name || d.title || '',
        poster: d.poster_path || null,
        ano: data ? Number(data.slice(0, 4)) || null : null,
        imdb: d.imdb_id || d.external_ids?.imdb_id || null,
      }
      if (titulos.size > 5000) titulos.clear()
      titulos.set(chave, titulo)
      return titulo
    } catch {
      return null
    }
  }

  /* os itens viram metas; quem não tem IMDb guardado pergunta ao TMDB (algumas por vez, com teto) */
  async function metasDe(itens, tipo) {
    const type = TIPO_STREMIO[tipo]
    let consultas = 0
    const metas = []
    for (let i = 0; i < itens.length; i += 8) {
      const lote = await Promise.all(itens.slice(i, i + 8).map(async (item) => {
        if (imdbValido(item.imdb)) return metaDe(item, item.imdb, type)
        if (consultas >= MAX_CONSULTAS_TMDB) return null
        consultas += 1
        const t = await tituloNoTmdb(tipo, item.id)
        return t ? metaDe({ ...t, ...item, poster: item.poster || t.poster }, t.imdb, type) : null
      }))
      metas.push(...lote.filter(Boolean))
    }
    return metas
  }

  const listasDe = (uid) => db.collection('usuarios').doc(uid).collection('listas')
  const configDe = (uid) => db.collection('usuarios').doc(uid).collection('configuracoes').doc('addon')

  /* ─── o "começou" ─── */
  const achados = new Map() // "serie:tt…" → título | null
  async function tituloPeloImdb(tipo, imdb) {
    const chave = `${tipo}:${imdb}`
    if (achados.has(chave)) return achados.get(chave)
    const r = await fetch(`${TMDB_API}/find/${imdb}?external_source=imdb_id&language=pt-BR&api_key=${TMDB_KEY.value()}`)
    const titulo = r.ok ? tituloDoFind(await r.json(), tipo) : null
    if (achados.size > 5000) achados.clear()
    achados.set(chave, titulo)
    return titulo
  }
  const anotados = new Map() // "uid:chave" → quando (não regrava o mesmo título a cada pedido)
  async function anotarComecou(uid, rota, userAgent) {
    const tipo = rota.tipo === 'series' ? 'serie' : 'filme'
    const titulo = await tituloPeloImdb(tipo, rota.imdb)
    if (!titulo) return
    const chave = chaveDoComecado({ tipo, id: titulo.id, temporada: rota.temporada, episodio: rota.episodio })
    const marca = `${uid}:${chave}`
    if (Date.now() - (anotados.get(marca) || 0) < INTERVALO_COMECOU) return
    if (anotados.size > 5000) anotados.clear()
    anotados.set(marca, Date.now())
    await configDe(uid).set({
      comecados: {
        [chave]: {
          tipo, ...titulo, imdb: rota.imdb, app: appDoPedido(userAgent), quando: Date.now(),
          ...(tipo === 'serie' ? { temporada: rota.temporada, episodio: rota.episodio } : {}),
        },
      },
    }, { merge: true })
  }

  async function catalogoDaLista(uid, rota, tipo) {
    const idLista = rota.id === 'mw-quero-ver' ? 'quero-ver' : rota.id.replace(/^mw-lista-/, '')
    const snap = await listasDe(uid).where('id', '==', idLista).limit(1).get()
    const itens = snap.empty ? [] : snap.docs[0].data()?.itens
    return metasDe(paginaDe(itens, tipo, rota.skip), tipo)
  }

  async function catalogoContinuar(uid, rota) {
    if (rota.tipo !== 'series' || rota.skip) return []
    const snap = await db.collection('usuarios').doc(uid).collection('episodiosVistos')
      .orderBy('atualizadoEm', 'desc').limit(EPISODIOS_LIDOS).get()
    const ids = seriesDoContinuar(snap.docs.map((d) => d.data()))
    return metasDe(ids.map((id) => ({ tipo: 'serie', id })), 'serie')
  }

  exports.addon = onRequest({ ...REGION_OPTIONS, secrets: [TMDB_KEY], memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*')
    res.set('Access-Control-Allow-Headers', '*')
    res.set('X-Robots-Tag', 'noindex')
    if (req.method === 'OPTIONS') { res.status(204).send(''); return }
    const nada = (status) => { res.set('Cache-Control', 'no-store'); res.status(status).json({ erro: 'Link inválido. Gere outro no Must Watch.' }) }

    const rota = lerRota(req.path)
    if (!rota) return nada(404)
    try {
      const doc = await db.collection('addonTokens').doc(rota.token).get()
      const uid = doc.exists ? doc.data()?.uid : null
      if (!uid) return nada(404)
      const ativo = await contaLibera(uid)

      // nenhuma fonte, nunca: só anota o "começou" (sem cache, senão o próximo pedido nem chega)
      if (rota.recurso === 'stream') {
        res.set('Cache-Control', 'private, no-store')
        if (ativo) await anotarComecou(uid, rota, req.get('user-agent')).catch((e) => console.warn('[addon] começou', e?.message || e))
        res.json({ streams: [], cacheMaxAge: 0 })
        return
      }
      res.set('Cache-Control', CACHE)

      if (rota.recurso === 'manifest') {
        let queroVer = []
        const listas = []
        if (ativo) {
          const snap = await listasDe(uid).get()
          for (const d of snap.docs) {
            const dados = d.data() || {}
            if (dados.tipo === 'quero-ver' || dados.id === 'quero-ver') queroVer = dados.itens || []
            else if (dados.id) listas.push({ id: String(dados.id), nome: dados.nome, itens: dados.itens || [], criada: Number(dados.criada || 0) })
          }
          listas.sort((a, b) => b.criada - a.criada)
        }
        res.json(manifestoDe({ queroVer, listas, ativo }))
        return
      }

      if (!ativo) { res.json({ metas: [] }); return }
      const tipo = rota.tipo === 'series' ? 'serie' : 'filme'
      const metas = rota.id === 'mw-continuar' ? await catalogoContinuar(uid, rota) : await catalogoDaLista(uid, rota, tipo)
      res.json({ metas })
    } catch (erro) {
      console.error('[addon]', rota.recurso, rota.id || '', erro?.message || erro)
      res.set('Cache-Control', 'no-store')
      res.status(500).json({ erro: 'Falhou agora. Tente de novo em instantes.' })
    }
  })

  /*
   * O link pessoal: { acao: 'gerar' } cria (ou troca) e devolve { url }; { acao: 'desligar' } apaga.
   * Só com o plano que libera o recurso. O endereço fica em usuarios/{uid}/configuracoes/addon,
   * que o próprio app lê para mostrar.
   */
  exports.addonLink = onCall(REGION_OPTIONS, async (request) => {
    const uid = acessoRequired(request, 'Sem acesso ao Must Watch.')
    const acao = request.data?.acao
    if (acao !== 'gerar' && acao !== 'desligar') throw new HttpsError('invalid-argument', 'Ação desconhecida.')
    if (acao === 'gerar' && !(await planoLibera(planoDoPedido(request)))) {
      throw new HttpsError('permission-denied', 'Conectar ao Stremio e ao Nuvio é do plano pago.')
    }

    const config = configDe(uid)
    const anterior = (await config.get()).data()?.token
    const lote = db.batch()
    if (tokenValido(anterior)) lote.delete(db.collection('addonTokens').doc(anterior))
    contas.delete(uid)

    if (acao === 'desligar') {
      lote.delete(config)
      await lote.commit()
      return { url: null }
    }
    const token = novoToken()
    const url = `${SITE}/addon/${token}/manifest.json`
    lote.set(db.collection('addonTokens').doc(token), { uid, criadoEm: Date.now() })
    lote.set(config, { token, url, criadoEm: Date.now() }, { merge: true }) // merge: os "começou" pendentes ficam
    await lote.commit()
    return { url }
  })
}

module.exports = {
  registrar, lerRota, manifestoDe, paginaDe, metaDe, seriesDoContinuar, tokenValido, novoToken, versaoDe,
  chaveDoComecado, appDoPedido, tituloDoFind,
}
