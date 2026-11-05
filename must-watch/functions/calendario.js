/*
 * As estreias no calendário do celular: um link de calendário (.ics) que o Google Agenda e o
 * Calendário do iPhone assinam uma vez e atualizam sozinhos. Entra o que a pessoa ACOMPANHA
 * (botão Acompanhar: usuarios/{uid}/configuracoes/acompanhamento, o mesmo do "Suas estreias"):
 *   série inteira   os episódios da temporada no ar e da próxima
 *   uma temporada   os episódios dela
 *   filme           a estreia no Brasil (cinema ou digital; sem ela, a mundial)
 * Séries pausadas ficam de fora. Cada episódio é um evento de dia inteiro (o TMDB só dá a data,
 * não a hora) com o link para a página dele no Must Watch.
 *
 * ENDEREÇO PESSOAL: https://mustwatch.com.br/calendario/{token}.ics. O token é aleatório
 * (calendarioTokens/{token} → { uid }); só as funções leem essa coleção. Quem gera e troca é a
 * função calendarioLink, e o app guarda o endereço em usuarios/{uid}/configuracoes/calendario.
 * Trocar o link apaga o antigo: quem o tiver passa a receber 404.
 *
 * CUSTO: a resposta sai com 6 h de cache na CDN do Hosting (os apps de calendário pedem de hora
 * em hora, alguns a cada poucos minutos: quase tudo para na CDN). Quando chega aqui: 1 leitura do
 * token + 1 do acompanhamento + 1 consulta ao Auth (o acesso, com cache de 10 min) + TMDB: 2
 * consultas por série (a série e as temporadas, juntas num append; +1 em inglês quando o nome em
 * português é só "Episódio 4") e 1 por filme, com cache de
 * 6 h na instância — mil pessoas acompanhando a mesma série = as mesmas 2 consultas.
 *
 * Testes em tests/calendario-ics.test.mjs (a parte pura: rota, alvos, eventos e o texto do .ics).
 */
const crypto = require('node:crypto')
const { nomeDoEpisodio, algumGenerico } = require('./gerado/dublagem.cjs') // src/utils/nomeEpisodio.js

const SITE = 'https://mustwatch.com.br' // o mesmo de src/utils/dominio.js
const TMDB_API = 'https://api.themoviedb.org/3'
const CACHE = 'public, max-age=3600, s-maxage=21600'
const VALIDADE_TMDB_MS = 6 * 3_600_000
const DIAS_ANTES = 14 // o que saiu há pouco continua na agenda
const DIAS_DEPOIS = 400
const MAX_SERIES = 60
const MAX_FILMES = 60
const MAX_EVENTOS = 600
const MAX_TEMPORADAS = 3 // por série: a no ar e as próximas

const tokenValido = (t) => /^[A-Za-z0-9_-]{24,64}$/.test(String(t || ''))
const novoToken = () => crypto.randomBytes(24).toString('base64url') // 32 caracteres
const urlDoToken = (token) => `${SITE}/calendario/${token}.ics`

/* /calendario/{token}.ics → o token, ou null */
function lerRota(caminho) {
  const partes = String(caminho || '').split('/').filter(Boolean)
  if (partes[0] === 'calendario') partes.shift()
  if (partes.length !== 1) return null
  const m = /^([A-Za-z0-9_-]+)\.ics$/.exec(partes[0])
  return m && tokenValido(m[1]) ? m[1] : null
}

/*
 * O que entra no calendário, a partir do documento do acompanhamento →
 *   { series: [{ id, titulo, temporadas: [n…] | null }], filmes: [{ id, titulo }] }
 * temporadas null = a série inteira. Série inteira e uma temporada dela: vale a série inteira.
 */
function alvosDoAcompanhamento(doc) {
  const acompanhando = doc?.acompanhando && typeof doc.acompanhando === 'object' ? doc.acompanhando : {}
  const pausadas = new Set(Object.keys(doc?.pausadas || {}).map((c) => Number(String(c).split(':')[1])))
  const series = new Map()
  const filmes = []
  const ordem = Object.values(acompanhando).sort((a, b) => Number(b?.em || 0) - Number(a?.em || 0))
  for (const item of ordem) {
    const id = Number(item?.id)
    if (!Number.isInteger(id) || id <= 0) continue
    const titulo = String(item.titulo || '').slice(0, 200)
    if (item.tipo === 'filme') {
      if (filmes.length < MAX_FILMES && !filmes.some((f) => f.id === id)) filmes.push({ id, titulo })
      continue
    }
    if (item.tipo !== 'serie' && item.tipo !== 'temporada') continue
    if (pausadas.has(id)) continue
    const atual = series.get(id)
    if (item.tipo === 'serie') {
      if (atual || series.size < MAX_SERIES) series.set(id, { id, titulo: atual?.titulo || titulo, temporadas: null })
    } else {
      const n = Number(item.temporada)
      if (!Number.isInteger(n) || n <= 0) continue
      if (atual) { if (atual.temporadas && !atual.temporadas.includes(n)) atual.temporadas.push(n) }
      else if (series.size < MAX_SERIES) series.set(id, { id, titulo, temporadas: [n] })
    }
  }
  return { series: [...series.values()], filmes }
}

/* as temporadas a pedir ao TMDB: as acompanhadas, ou (série inteira) a do último episódio e as seguintes */
function temporadasParaPedir(alvo, tv) {
  const existentes = (tv?.seasons || []).map((s) => Number(s.season_number)).filter((n) => n > 0)
  if (alvo.temporadas) return alvo.temporadas.filter((n) => existentes.includes(n)).slice(0, MAX_TEMPORADAS)
  const desde = Number(tv?.last_episode_to_air?.season_number) || Number(tv?.next_episode_to_air?.season_number) || 1
  return existentes.filter((n) => n >= desde).sort((a, b) => a - b).slice(0, MAX_TEMPORADAS)
}

const soData = (iso) => String(iso || '').slice(0, 10)
const ehData = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d)
function janela(agora) {
  const hoje = new Date(agora)
  const base = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate())
  const dia = (n) => new Date(base + n * 86_400_000).toISOString().slice(0, 10)
  return { de: dia(-DIAS_ANTES), ate: dia(DIAS_DEPOIS) }
}

/*
 * os episódios de uma série (as temporadas já vindas do TMDB) → eventos dentro da janela.
 * nomesEn: { "2:5": "The Return" }, para o nome que em português é só "Episódio 5"
 */
function eventosDaSerie(serie, temporadas, { de, ate }, nomesEn = {}) {
  const eventos = []
  for (const t of temporadas || []) {
    for (const ep of t?.episodes || []) {
      const data = soData(ep.air_date)
      if (!ehData(data) || data < de || data > ate) continue
      const s = Number(ep.season_number ?? t.season_number)
      const e = Number(ep.episode_number)
      if (!s || !e) continue
      const nome = nomeDoEpisodio(ep.name, nomesEn[`${s}:${e}`], 0)
      eventos.push({
        uid: `mw-serie-${serie.id}-s${s}e${e}@mustwatch.com.br`,
        data,
        titulo: `${serie.titulo} · T${s}E${e}${nome ? ` · ${nome}` : ''}`,
        descricao: e === 1 ? `Estreia da temporada ${s} de ${serie.titulo}.` : `Episódio ${e} da temporada ${s} de ${serie.titulo}.`,
        url: `${SITE}/episodio/${serie.id}/${s}/${e}`,
      })
    }
  }
  return eventos
}

/* a estreia de um filme: a do Brasil (cinema ou digital), senão a mundial */
function estreiaDoFilme(d) {
  const br = (d?.release_dates?.results || []).find((r) => r.iso_3166_1 === 'BR')
  const datas = (br?.release_dates || [])
    .filter((x) => [2, 3, 4].includes(x.type) && x.release_date)
    .sort((a, b) => a.release_date.localeCompare(b.release_date))
  if (datas[0]) return { data: soData(datas[0].release_date), onde: datas[0].type === 4 ? 'digital' : 'cinema' }
  return d?.release_date ? { data: soData(d.release_date), onde: null } : null
}

function eventoDoFilme(filme, d, { de, ate }) {
  const estreia = estreiaDoFilme(d)
  if (!estreia || !ehData(estreia.data) || estreia.data < de || estreia.data > ate) return null
  const titulo = d?.title || filme.titulo
  const onde = { cinema: 'nos cinemas', digital: 'no digital' }[estreia.onde]
  return {
    uid: `mw-filme-${filme.id}@mustwatch.com.br`,
    data: estreia.data,
    titulo: `Estreia: ${titulo}`,
    descricao: onde ? `${titulo} estreia ${onde} no Brasil.` : `${titulo} estreia.`,
    url: `${SITE}/titulo/filme/${filme.id}`,
  }
}

/* ─── o texto do .ics (RFC 5545) ─── */
const escapar = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const dataIcs = (iso) => iso.replace(/-/g, '')
const diaSeguinte = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
const carimbo = (agora) => new Date(agora).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/* linhas com mais de 75 bytes quebram, e a continuação começa com um espaço (sem partir um acento ao meio) */
function dobrar(linha) {
  const partes = []
  let atual = ''
  let bytes = 0
  for (const ch of linha) {
    const n = Buffer.byteLength(ch)
    if (bytes + n > (partes.length ? 74 : 75)) { partes.push(atual); atual = ''; bytes = 0 }
    atual += ch
    bytes += n
  }
  partes.push(atual)
  return partes.join('\r\n ')
}

function montarIcs(eventos, { agora = Date.now() } = {}) {
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Must Watch//Estreias//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Must Watch · Estreias',
    'X-WR-CALDESC:Episódios e estreias do que você acompanha no Must Watch',
    'X-WR-TIMEZONE:America/Sao_Paulo',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ]
  const ordenados = [...eventos].sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo)).slice(0, MAX_EVENTOS)
  for (const e of ordenados) {
    linhas.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${carimbo(agora)}`,
      `DTSTART;VALUE=DATE:${dataIcs(e.data)}`,
      `DTEND;VALUE=DATE:${dataIcs(diaSeguinte(e.data))}`,
      `SUMMARY:${escapar(e.titulo)}`,
      `DESCRIPTION:${escapar(`${e.descricao}\n${e.url}`)}`,
      `URL:${e.url}`,
      'TRANSP:TRANSPARENT', // dia inteiro sem ocupar a agenda
      'END:VEVENT',
    )
  }
  linhas.push('END:VCALENDAR')
  return `${linhas.map(dobrar).join('\r\n')}\r\n`
}

function registrar(exports, { db, REGION_OPTIONS, TMDB_KEY }) {
  const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
  const { getAuth } = require('firebase-admin/auth')
  const { temAcesso } = require('./acesso')
  const { acessoRequired, USER_AGENT } = require('./comum')

  /* o calendário é pedido sem login: o acesso vem das claims da conta dona do token */
  const contas = new Map() // uid → { em, liberado }
  async function contaLibera(uid) {
    const salvo = contas.get(uid)
    if (salvo && Date.now() - salvo.em < 10 * 60_000) return salvo.liberado
    let liberado = false
    try {
      liberado = temAcesso((await getAuth().getUser(uid)).customClaims || {})
    } catch {
      liberado = false // conta apagada
    }
    if (contas.size > 2000) contas.clear()
    contas.set(uid, { em: Date.now(), liberado })
    return liberado
  }

  /* TMDB com cache na instância (a mesma série serve para todo mundo que a acompanha) */
  const cacheTmdb = new Map() // caminho → { em, dados }
  async function tmdb(caminho, params = {}, idioma = 'pt-BR') {
    const chave = `${idioma}:${caminho}?${new URLSearchParams(params)}`
    const salvo = cacheTmdb.get(chave)
    if (salvo && Date.now() - salvo.em < VALIDADE_TMDB_MS) return salvo.dados
    const url = new URL(`${TMDB_API}/${caminho}`)
    url.search = new URLSearchParams({ api_key: TMDB_KEY.value(), language: idioma, ...params })
    const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
    const dados = r.ok ? await r.json() : null // 404: título que saiu do TMDB fica de fora
    if (cacheTmdb.size > 3000) cacheTmdb.clear()
    cacheTmdb.set(chave, { em: Date.now(), dados })
    return dados
  }

  async function eventosDe({ series, filmes }, agora) {
    const limites = janela(agora)
    const eventos = []
    const tarefas = [
      ...series.map(async (alvo) => {
        const tv = await tmdb(`tv/${alvo.id}`)
        if (!tv) return
        const numeros = temporadasParaPedir(alvo, tv)
        if (!numeros.length) return
        const params = { append_to_response: numeros.map((n) => `season/${n}`).join(',') }
        const comTemporadas = await tmdb(`tv/${alvo.id}`, params)
        const temporadas = numeros.map((n) => comTemporadas?.[`season/${n}`]).filter(Boolean)
        // nome genérico ("Episódio 4"): a mesma consulta em inglês (1 a mais, também em cache)
        const nomesEn = {}
        if (temporadas.some((t) => algumGenerico(t.episodes))) {
          const en = await tmdb(`tv/${alvo.id}`, params, 'en-US').catch(() => null)
          for (const n of numeros) for (const ep of en?.[`season/${n}`]?.episodes || []) nomesEn[`${n}:${ep.episode_number}`] = ep.name
        }
        eventos.push(...eventosDaSerie({ id: alvo.id, titulo: tv.name || alvo.titulo }, temporadas, limites, nomesEn))
      }),
      ...filmes.map(async (filme) => {
        const d = await tmdb(`movie/${filme.id}`, { append_to_response: 'release_dates' })
        const evento = d && eventoDoFilme(filme, d, limites)
        if (evento) eventos.push(evento)
      }),
    ]
    // uma série com problema não derruba o calendário inteiro
    const resultados = await Promise.allSettled(tarefas)
    const falhas = resultados.filter((r) => r.status === 'rejected')
    if (falhas.length) console.warn('[calendario]', falhas.length, 'título(s) sem dados:', falhas[0].reason?.message || falhas[0].reason)
    return eventos
  }

  exports.calendario = onRequest({ ...REGION_OPTIONS, secrets: [TMDB_KEY], memory: '256MiB', timeoutSeconds: 60 }, async (req, res) => {
    res.set('X-Robots-Tag', 'noindex')
    const token = lerRota(req.path)
    const nada = () => { res.set('Cache-Control', 'no-store'); res.status(404).send('Link inválido. Gere outro no Must Watch.') }
    if (!token) return nada()
    try {
      const doc = await db.collection('calendarioTokens').doc(token).get()
      const uid = doc.exists ? doc.data()?.uid : null
      if (!uid) return nada()
      const agora = Date.now()
      let eventos = []
      if (await contaLibera(uid)) {
        const acompanhamento = await db.collection('usuarios').doc(uid).collection('configuracoes').doc('acompanhamento').get()
        eventos = await eventosDe(alvosDoAcompanhamento(acompanhamento.data()), agora)
      }
      res.set('Cache-Control', CACHE)
      res.set('Content-Type', 'text/calendar; charset=utf-8')
      res.set('Content-Disposition', 'inline; filename="must-watch.ics"')
      res.send(montarIcs(eventos, { agora }))
    } catch (erro) {
      console.error('[calendario]', erro?.message || erro)
      res.set('Cache-Control', 'no-store')
      res.status(500).send('Falhou agora. O calendário tenta de novo sozinho.')
    }
  })

  /*
   * O link pessoal: { acao: 'gerar' } cria (ou troca) e devolve { url }; { acao: 'desligar' } apaga.
   * O endereço fica em usuarios/{uid}/configuracoes/calendario, que o próprio app lê para mostrar.
   */
  exports.calendarioLink = onCall(REGION_OPTIONS, async (request) => {
    const uid = acessoRequired(request, 'Sem acesso ao Must Watch.')
    const acao = request.data?.acao
    if (acao !== 'gerar' && acao !== 'desligar') throw new HttpsError('invalid-argument', 'Ação desconhecida.')

    const config = db.collection('usuarios').doc(uid).collection('configuracoes').doc('calendario')
    const anterior = (await config.get()).data()?.token
    const lote = db.batch()
    if (tokenValido(anterior)) lote.delete(db.collection('calendarioTokens').doc(anterior))
    contas.delete(uid)

    if (acao === 'desligar') {
      lote.delete(config)
      await lote.commit()
      return { url: null }
    }
    const token = novoToken()
    const url = urlDoToken(token)
    lote.set(db.collection('calendarioTokens').doc(token), { uid, criadoEm: Date.now() })
    lote.set(config, { token, url, criadoEm: Date.now() })
    await lote.commit()
    return { url }
  })
}

module.exports = {
  registrar, lerRota, tokenValido, novoToken, urlDoToken, alvosDoAcompanhamento, temporadasParaPedir,
  eventosDaSerie, estreiaDoFilme, eventoDoFilme, montarIcs, janela, dobrar,
}
