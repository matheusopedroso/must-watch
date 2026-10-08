/*
 * Pluto TV: grade dos canais ao vivo do Brasil, para o app mostrar "Ver no Pluto TV" na página
 * do título e a faixa "Agora na Pluto TV" na Início.
 *
 *   pluto/grade → { versao: 3, atualizadoEm, de, ate, total, dados: texto JSON de
 *     { canais: { id: [número, nome, slug, logo] },
 *       programas: [[canalId, início(ms), fim(ms), título, série|null, 'f'|'s', pôster|null, chaveTmdb|null, ano|null]] } }
 *     (série: título = nome da série; episódios seguidos da mesma série viram um bloco;
 *      pôster: o do TMDB ("/abc.jpg") quando o título foi achado, senão o da Pluto (link completo))
 *   pluto/mapa  → { dados: texto JSON de { "f:titulo normalizado": [chave|null, pôster, ano, vistoEm, buscadoEm] } }
 *     correspondência Pluto → TMDB: cada título é procurado no TMDB UMA vez (sem par: de novo só
 *     depois de 30 dias); some do mapa quem não aparece na grade há 90 dias. 1 leitura por atualização.
 *
 * Fonte: API pública NÃO oficial do Pluto TV (api.pluto.tv/v2/channels), a mesma que o site usa.
 * A região vem do IP de quem pede: a função roda em São Paulo, então a grade é a brasileira.
 * Se a API mudar ou falhar, o documento antigo fica (o app esconde o que já acabou), a falha
 * fica registrada na grade (ultimaFalha) e o cartão do admin avisa.
 * Gravado como TEXTO (um campo só): nenhum índice.
 */
const URL_GRADE = 'https://api.pluto.tv/v2/channels'
const ANTES_MS = 3 * 60 * 60 * 1000  // pega o que começou até 3 h atrás e ainda passa
const DEPOIS_MS = 12 * 60 * 60 * 1000 // e as próximas 12 h (a função roda a cada 3 h)
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

const texto = (v, max = 160) => (v ? String(v).trim().slice(0, max) : null)
const numero = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null)
// sem os parâmetros de tamanho (?fit=…&w=…): o app pede o tamanho que precisa
const caminhoImagem = (img) => texto(String(img?.path || (typeof img === 'string' ? img : '')).split('?')[0], 300)

/*
 * Resposta da API → formato compacto (só filmes e séries; "ao vivo" de notícia fica de fora).
 * Programas seguidos do mesmo título no mesmo canal viram um bloco só: canais dedicados
 * (ex.: um canal só de Mr. Bean) ficam com 1 entrada em vez de dezenas de episódios.
 */
function montarGrade(canais, agora = Date.now()) {
  const saida = { canais: {}, programas: [] }
  for (const c of Array.isArray(canais) ? canais : []) {
    if (!c?._id || !Array.isArray(c.timelines)) continue
    const blocos = []
    const linhas = c.timelines
      .map((t) => ({ t, inicio: Date.parse(t?.start), fim: Date.parse(t?.stop) }))
      .filter((x) => Number.isFinite(x.inicio) && Number.isFinite(x.fim) && x.fim > agora)
      .sort((a, b) => a.inicio - b.inicio)
    for (const { t, inicio, fim } of linhas) {
      const ep = t.episode || {}
      const tipoSerie = String(ep.series?.type || '').toLowerCase()
      if (tipoSerie === 'live') continue
      const filme = tipoSerie === 'film' || tipoSerie === 'movie'
      const serie = filme ? null : texto(ep.series?.name)
      // série: o bloco leva o nome da série (os episódios não são mostrados)
      const titulo = filme ? texto(t.title || ep.name) : (serie || texto(t.title || ep.name))
      const anterior = blocos[blocos.length - 1]
      if (anterior && anterior[3] === titulo && anterior[4] === serie && inicio <= anterior[2] + 60_000) {
        anterior[2] = Math.max(anterior[2], fim)
        continue
      }
      // filme leva o pôster (a faixa "Agora na Pluto TV" da Início mostra); série não precisa
      blocos.push([c._id, inicio, fim, titulo, serie, filme ? 'f' : 's', filme ? (caminhoImagem(ep.poster) || null) : null])
    }
    if (!blocos.length) continue
    saida.programas.push(...blocos)
    saida.canais[c._id] = [numero(c.number), texto(c.name, 80), texto(c.slug, 120), caminhoImagem(c.colorLogoPNG) || caminhoImagem(c.logo)]
  }
  return saida
}

/* ---------- correspondência Pluto → TMDB ---------- */
const DIA = 24 * 60 * 60 * 1000
const REBUSCAR_SEM_PAR_MS = 30 * DIA
const ESQUECER_MS = 90 * DIA
const MAX_BUSCAS_POR_VEZ = 400 // o resto fica para a próxima atualização

// mesma normalização do app (src/utils/pluto.js → normalizarTituloPluto)
function normalizarTitulo(t) {
  return String(t || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(\s*\d{4}\s*\)\s*$/, '')
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
const anoNoTitulo = (t) => Number((/\((\d{4})\)\s*$/.exec(String(t || '')) || [])[1]) || null
const semAno = (t) => String(t || '').replace(/\(\s*\d{4}\s*\)\s*$/, '').trim()
const chaveMapa = (programa) => {
  const filme = programa[5] === 'f'
  const nome = filme ? programa[3] : (programa[4] || programa[3])
  const n = normalizarTitulo(nome)
  return n.length >= 3 ? `${filme ? 'f' : 's'}:${n}` : null
}

/*
 * Melhor resultado do TMDB para um nome da Pluto (null se nenhum serve):
 * nome igual (3 pontos); nome do TMDB começa com o da Pluto (2); o da Pluto começa com o do
 * TMDB (1, só passa com o ano batendo); entre os 6 primeiros. Ano igual (±1) soma 1, ano
 * diferente tira 2; posição na lista desempata. Mínimo para aceitar: 1,5.
 */
function escolherTmdb(resultados, nome, filme, ano = null) {
  const alvo = normalizarTitulo(nome)
  let melhor = null
  let pontos = 0
  ;(resultados || []).slice(0, 6).forEach((r, i) => {
    const nomes = (filme ? [r.title, r.original_title] : [r.name, r.original_name]).map(normalizarTitulo).filter(Boolean)
    let p = 0
    if (nomes.includes(alvo)) p = 3
    // o TMDB acrescenta um subtítulo ("Parte 5" → "Parte 5 - Um Novo Começo"): bom sinal
    else if (alvo.length >= 8 && nomes.some((n) => n.startsWith(alvo))) p = 2
    // a Pluto tem palavras a mais ("Sexta-Feira 13 - Parte 5" x "Sexta-Feira 13"): fraco, só com o ano batendo
    else if (nomes.some((n) => n.length >= 8 && alvo.startsWith(n))) p = 1
    if (!p) return
    const anoR = Number(String((filme ? r.release_date : r.first_air_date) || '').slice(0, 4)) || null
    if (ano && anoR) p += Math.abs(anoR - ano) <= 1 ? 1 : -2
    p -= i * 0.1
    if (p > pontos) { pontos = p; melhor = r }
  })
  return pontos >= 1.5 ? melhor : null
}

async function buscarNoTmdb(chaveTmdbApi, nome, filme) {
  const url = new URL(`https://api.themoviedb.org/3/search/${filme ? 'movie' : 'tv'}`)
  url.searchParams.set('api_key', chaveTmdbApi)
  url.searchParams.set('language', 'pt-BR')
  url.searchParams.set('query', semAno(nome))
  url.searchParams.set('include_adult', 'false')
  const r = await fetch(url, { headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error(`TMDB ${r.status}`)
  const d = await r.json()
  const achado = escolherTmdb(d.results, nome, filme, anoNoTitulo(nome))
  if (!achado) return null
  const data = filme ? achado.release_date : achado.first_air_date
  return [`${filme ? 'filme' : 'serie'}:${achado.id}`, achado.poster_path || null, Number(String(data || '').slice(0, 4)) || null]
}

// completa o mapa com os títulos da grade que ainda não foram procurados (em paralelo, 8 por vez)
async function completarMapa(mapa, programas, chaveTmdbApi, agora, logger) {
  const pendentes = new Map() // chave do mapa -> [nome, filme]
  for (const p of programas) {
    const k = chaveMapa(p)
    if (!k) continue
    const atual = mapa[k]
    if (atual) atual[3] = agora // visto agora
    const precisa = !atual || (!atual[0] && agora - Number(atual[4] || 0) > REBUSCAR_SEM_PAR_MS)
    if (precisa && !pendentes.has(k)) pendentes.set(k, [p[5] === 'f' ? p[3] : (p[4] || p[3]), p[5] === 'f'])
  }
  let mudou = false
  const fila = [...pendentes].slice(0, MAX_BUSCAS_POR_VEZ)
  let falhas = 0
  const trabalhar = async () => {
    while (fila.length) {
      const [k, [nome, filme]] = fila.shift()
      try {
        const r = await buscarNoTmdb(chaveTmdbApi, nome, filme)
        mapa[k] = [r?.[0] || null, r?.[1] || null, r?.[2] || null, agora, agora]
        mudou = true
      } catch {
        falhas++ // tenta de novo na próxima atualização
      }
    }
  }
  if (chaveTmdbApi && fila.length) await Promise.all(Array.from({ length: 8 }, trabalhar))
  // esquece quem sumiu da grade há muito tempo (o mapa não cresce para sempre)
  for (const [k, v] of Object.entries(mapa)) {
    if (agora - Number(v[3] || 0) > ESQUECER_MS) { delete mapa[k]; mudou = true }
  }
  if (pendentes.size) logger?.info?.(`Pluto TV → TMDB: ${pendentes.size} títulos novos, ${Math.min(pendentes.size, MAX_BUSCAS_POR_VEZ)} procurados${falhas ? `, ${falhas} falhas` : ''}`)
  return mudou
}

// põe o código, o pôster e o ano do TMDB em cada programa da grade
function aplicarMapa(programas, mapa) {
  for (const p of programas) {
    const v = mapa[chaveMapa(p)]
    if (!v?.[0]) { p[7] = null; p[8] = null; continue }
    p[7] = v[0]
    if (v[1]) p[6] = v[1] // pôster do TMDB no lugar do da Pluto
    p[8] = v[2] || null
  }
}

async function atualizarGrade(db, logger, { chaveTmdb = null, agora = Date.now() } = {}) {
  const de = new Date(agora - ANTES_MS).toISOString()
  const ate = new Date(agora + DEPOIS_MS).toISOString()
  const resposta = await fetch(`${URL_GRADE}?start=${encodeURIComponent(de)}&stop=${encodeURIComponent(ate)}`, {
    headers: { accept: 'application/json', 'user-agent': NAVEGADOR },
  })
  if (!resposta.ok) throw new Error(`Pluto TV respondeu ${resposta.status}`)
  const canais = await resposta.json()
  const grade = montarGrade(canais, agora)
  if (!grade.programas.length) throw new Error('Pluto TV: grade vazia (a API pode ter mudado)')

  // correspondência com o TMDB (1 leitura; gravação só se apareceu título novo)
  const refMapa = db.collection('pluto').doc('mapa')
  const snapMapa = await refMapa.get()
  let mapa = {}
  try { mapa = JSON.parse(snapMapa.exists ? snapMapa.data().dados || '{}' : '{}') } catch { mapa = {} }
  const mapaMudou = await completarMapa(mapa, grade.programas, chaveTmdb, agora, logger)
  aplicarMapa(grade.programas, mapa)

  const dados = JSON.stringify(grade)
  const lote = db.batch()
  // sem merge: a gravação boa também apaga a "ultimaFalha" anterior
  lote.set(db.collection('pluto').doc('grade'), {
    versao: 3, atualizadoEm: agora, de: agora - ANTES_MS, ate: agora + DEPOIS_MS,
    total: grade.programas.length, dados,
  })
  if (mapaMudou || !snapMapa.exists) lote.set(refMapa, { dados: JSON.stringify(mapa), atualizadoEm: agora })
  await lote.commit()

  const comPar = grade.programas.filter((p) => p[7]).length
  logger?.info?.(`Pluto TV: ${Object.keys(grade.canais).length} canais, ${grade.programas.length} programas (${comPar} ligados ao TMDB), ${Math.round(dados.length / 1024)} KB`)
  return { canais: Object.keys(grade.canais).length, programas: grade.programas.length, comPar, bytes: dados.length }
}

// falha: fica registrada na grade (o cartão do admin avisa); a grade anterior continua valendo
async function registrarFalha(db, erro) {
  await db.collection('pluto').doc('grade').set({ ultimaFalha: { em: Date.now(), mensagem: String(erro?.message || erro).slice(0, 300) } }, { merge: true })
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  // mesma chave do app (VITE_TMDB_KEY): firebase functions:secrets:set TMDB_KEY
  const TMDB_KEY = defineSecret('TMDB_KEY')
  const opcoes = { ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 300, memory: '512MiB' }

  // a cada 3 horas (a grade cobre as próximas 12 h, então uma falha isolada não apaga nada)
  exports.plutoGrade = onSchedule({ ...opcoes, schedule: 'every 3 hours' }, async () => {
    try {
      await atualizarGrade(db, logger, { chaveTmdb: TMDB_KEY.value() })
    } catch (erro) {
      logger.warn(`Pluto TV: não atualizou (${erro.message})`)
      await registrarFalha(db, erro).catch(() => {})
    }
  })

  // admin: atualiza na hora (botão no painel)
  exports.plutoAtualizar = onCall(opcoes, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin pode atualizar a grade.')
    try {
      return await atualizarGrade(db, logger, { chaveTmdb: TMDB_KEY.value() })
    } catch (erro) {
      await registrarFalha(db, erro).catch(() => {})
      throw new HttpsError('unavailable', erro.message)
    }
  })
}

module.exports = { montarGrade, atualizarGrade, normalizarTitulo, escolherTmdb, chaveMapa, completarMapa, aplicarMapa, registrar }
