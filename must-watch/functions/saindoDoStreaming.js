/*
 * O catálogo dos streamings do Brasil, pela Streaming Availability (/changes), em UM documento:
 *   SAÍDAS    o que sai dos catálogos de ASSINATURA e GRÁTIS nos próximos 30 dias
 *             (faixa "Saindo do streaming" da Início e aviso nos últimos 3 dias)
 *   CHEGADAS  o que entrou nesses catálogos nos últimos 7 dias (aviso "Chegou no streaming")
 *
 *   indices/saindoDoStreaming → {
 *     atualizadoEm, completo, itens: { 'filme:123': [{ s, d }] },   saídas: d = ÚLTIMO dia no catálogo
 *     chegadasEm, chegadas: { 'filme:123': [{ s, d }] },             chegadas: d = dia em que entrou
 *     catalogos: ['netflix.subscription', …]                         (a rotina de chegadas reaproveita)
 *   }
 *   s = o nome do serviço ("Netflix"), i = o id dele na API ("netflix": o app relaciona com os
 *   "Meus streamings" da pessoa, utils/saindoDoStreaming.js); dias no horário de Brasília.
 *
 * Rotinas (e o "Atualizar agora" do admin, em Sistema → Integrações, que roda as duas):
 *   segunda 6h10  saídas:   1 consulta /countries/br + 1 por página (25 saídas; ~6 a 10 páginas)
 *   todo dia 6h20 chegadas: 1 a 2 páginas das últimas 48h (as já guardadas não repetem)
 * ~90 consultas por mês da cota de 1.000, a mesma do "Onde assistir com links"
 * (functions/streamingApi.js), que tem a preferência: com menos de RESERVA_ROTINA sobrando, as
 * rotinas não consultam (fica o que já estava).
 * Aluguel, compra e canais (addon) ficam de fora: loja não é catálogo.
 * O app lê 1 vez por aparelho por dia e cruza com o Quero ver e as listas no próprio aparelho
 * (utils/saindoDoStreaming.js). Testes em tests/saindo-do-streaming.test.mjs.
 */
const { API, cabecalhos, lerCota, anotarCota } = require('./streamingApi')

const MAX_PAGINAS = 16
const MAX_PAGINAS_CHEGADAS = 4
const HORAS_CHEGADAS = 48 // a rotina é diária: 48h cobrem um dia em que ela falhou
const DIAS_CHEGADAS = 7 // quanto tempo uma chegada fica no índice (o aviso vale 7 dias)
const RESERVA_ROTINA = 200 // o "Onde assistir" título a título continua com folga até o fim do mês
const JANELA_DIAS = 30 // a API aceita até 31 dias no futuro (contados no segundo da consulta)
const MAX_CATALOGOS = 32
const TIPOS_QUE_CONTAM = ['subscription', 'free']
const FUSO = 'America/Sao_Paulo'

/* os serviços do país (/countries/br) → ['netflix.subscription', 'prime.free', …] */
function catalogosDoPais(pais) {
  const saida = []
  for (const s of pais?.services || []) {
    if (!s?.id) continue
    for (const tipo of TIPOS_QUE_CONTAM) if (s.streamingOptionTypes?.[tipo]) saida.push(`${s.id}.${tipo}`)
  }
  return saida.slice(0, MAX_CATALOGOS)
}

/*
 * O instante da saída → o último dia em que ainda dá para ver, no horário de Brasília.
 * A Netflix marca 23:59:59 do último dia; a Prime, 00:00:00 do dia seguinte: 1 segundo antes
 * acerta as duas.
 */
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' })
function ultimoDia(segundos) {
  const s = Number(segundos)
  return Number.isFinite(s) && s > 0 ? formatoDia.format(new Date((s - 1) * 1000)) : null
}

/* "movie/550" → "filme:550"; "tv/1399" → "serie:1399" (o formato das chaves do app) */
function chaveDoShow(show) {
  const [tipo, id] = String(show?.tmdbId || '').split('/')
  const n = Number(id)
  if (!Number.isInteger(n) || n <= 0) return null
  if (tipo === 'movie') return `filme:${n}`
  if (tipo === 'tv') return `serie:${n}`
  return null
}

/* o instante → o dia, no horário de Brasília (a chegada vale no dia em que entrou) */
function diaDe(segundos) {
  const s = Number(segundos)
  return Number.isFinite(s) && s > 0 ? formatoDia.format(new Date(s * 1000)) : null
}

/*
 * Junta uma página de /changes em `itens` ({ chave: [{ s, d }] }), um serviço por título:
 *   saídas (expiring): o dia mais próximo; chegadas (new): o mais recente.
 * Cada título em ordem de dia. Devolve o próprio `itens`.
 */
function juntarMudancas(itens, pagina, tipo = 'expiring') {
  const shows = pagina?.shows || {}
  const saida = tipo === 'expiring'
  for (const c of pagina?.changes || []) {
    if (c?.changeType !== tipo || c.itemType !== 'show' || !TIPOS_QUE_CONTAM.includes(c.streamingOptionType)) continue
    const chave = chaveDoShow(shows[c.showId])
    const d = saida ? ultimoDia(c.timestamp) : diaDe(c.timestamp)
    const s = String(c.service?.name || c.service?.id || '').slice(0, 40)
    const i = String(c.service?.id || '').slice(0, 40)
    if (!chave || !d || !s) continue
    const lista = itens[chave] || (itens[chave] = [])
    const atual = lista.find((x) => x.s === s)
    if (!atual) lista.push(i ? { s, i, d } : { s, d })
    else if (saida ? d < atual.d : d > atual.d) atual.d = d
    lista.sort((a, b) => a.d.localeCompare(b.d) || a.s.localeCompare(b.s))
  }
  return itens
}
const juntarSaidas = (itens, pagina) => juntarMudancas(itens, pagina, 'expiring')
const juntarChegadas = (itens, pagina) => juntarMudancas(itens, pagina, 'new')

/* as chegadas dos últimos `dias` (o documento não cresce sem parar) */
function podarChegadas(chegadas = {}, agora = Date.now(), dias = DIAS_CHEGADAS) {
  const limite = diaDe(agora / 1000 - dias * 86_400)
  const saida = {}
  for (const [chave, lista] of Object.entries(chegadas || {})) {
    const recentes = (Array.isArray(lista) ? lista : []).filter((x) => x?.s && x.d >= limite)
    if (recentes.length) saida[chave] = recentes
  }
  return saida
}

/* as páginas de /changes, enquanto houver e a cota deixar → { paginas, mais, falhou } */
async function lerPaginas(db, pedir, params, maximo, aoLer) {
  let cursor = null
  let paginas = 0
  let mais = true
  while (mais && paginas < maximo) {
    if (cursor) params.set('cursor', cursor)
    const r = await pedir(`/changes?${params}`)
    paginas++
    const sobra = anotarCota(db, r)
    if (!r.ok) {
      // a 1ª página falhou: quem chamou não troca o que já estava por um vazio
      if (paginas === 1) throw new Error(`Streaming Availability ${r.status}`)
      break
    }
    const pagina = await r.json()
    aoLer(pagina)
    cursor = pagina?.nextCursor || null
    mais = Boolean(pagina?.hasMore && cursor)
    if (sobra !== null && sobra < RESERVA_ROTINA) break
  }
  return { paginas, mais }
}

const refIndice = (db) => db.collection('indices').doc('saindoDoStreaming')
const pedidor = (chave) => {
  const headers = cabecalhos(chave)
  return (caminho) => fetch(`${API}${caminho}`, { headers, signal: AbortSignal.timeout(20_000) })
}

async function atualizarSaindo(db, chave, agora = Date.now()) {
  if ((await lerCota(db)) < RESERVA_ROTINA) return { pulou: 'cota' }
  const pedir = pedidor(chave)

  const rPais = await pedir('/countries/br?output_language=en')
  anotarCota(db, rPais)
  if (!rPais.ok) throw new Error(`Streaming Availability ${rPais.status} (países)`)
  const catalogos = catalogosDoPais(await rPais.json())
  if (!catalogos.length) throw new Error('Nenhum catálogo do Brasil na resposta')

  const de = Math.floor(agora / 1000)
  const itens = {}
  const params = new URLSearchParams({
    country: 'br', change_type: 'expiring', item_type: 'show', catalogs: catalogos.join(','),
    from: String(de), to: String(de + JANELA_DIAS * 86_400), order_direction: 'asc', output_language: 'en',
  })
  const { paginas, mais } = await lerPaginas(db, pedir, params, MAX_PAGINAS, (p) => juntarSaidas(itens, p))

  // mergeFields: troca estes campos inteiros e deixa as chegadas como estão
  await refIndice(db).set({ atualizadoEm: agora, completo: !mais, itens, catalogos }, { mergeFields: ['atualizadoEm', 'completo', 'itens', 'catalogos'] })
  return { titulos: Object.keys(itens).length, consultas: paginas + 1, completo: !mais }
}

/* as chegadas das últimas 48h somadas às que já estavam (das mais novas para as mais antigas) */
async function atualizarChegadas(db, chave, agora = Date.now()) {
  if ((await lerCota(db)) < RESERVA_ROTINA) return { pulou: 'cota' }
  const atual = (await refIndice(db).get()).data() || {}
  const pedir = pedidor(chave)
  let consultas = 0
  let catalogos = Array.isArray(atual.catalogos) && atual.catalogos.length ? atual.catalogos : null
  if (!catalogos) {
    const rPais = await pedir('/countries/br?output_language=en')
    consultas++
    anotarCota(db, rPais)
    if (!rPais.ok) throw new Error(`Streaming Availability ${rPais.status} (países)`)
    catalogos = catalogosDoPais(await rPais.json())
  }

  const ate = Math.floor(agora / 1000)
  const chegadas = podarChegadas(atual.chegadas, agora)
  const params = new URLSearchParams({
    country: 'br', change_type: 'new', item_type: 'show', catalogs: catalogos.join(','),
    from: String(ate - HORAS_CHEGADAS * 3600), to: String(ate), order_direction: 'desc', output_language: 'en',
  })
  const { paginas } = await lerPaginas(db, pedir, params, MAX_PAGINAS_CHEGADAS, (p) => juntarChegadas(chegadas, p))

  await refIndice(db).set({ chegadasEm: agora, chegadas, catalogos }, { mergeFields: ['chegadasEm', 'chegadas', 'catalogos'] })
  return { chegadas: Object.keys(chegadas).length, consultas: consultas + paginas }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const SA_RAPIDAPI_KEY = defineSecret('SA_RAPIDAPI_KEY')
  const opcoes = { ...REGION_OPTIONS, secrets: [SA_RAPIDAPI_KEY], timeoutSeconds: 180 }

  exports.saindoDoStreamingSemanal = onSchedule({ ...opcoes, schedule: '10 6 * * 1', timeZone: FUSO }, async () => {
    try {
      const r = await atualizarSaindo(db, SA_RAPIDAPI_KEY.value())
      if (r.pulou) logger.warn('Saindo do streaming: cota baixa, ficou o índice anterior')
      else logger.info(`Saindo do streaming: ${r.titulos} títulos, ${r.consultas} consultas${r.completo ? '' : ' (parou antes do fim)'}`)
    } catch (erro) {
      logger.error(`Saindo do streaming falhou (${erro.message})`)
    }
  })

  exports.chegouNoStreamingDiario = onSchedule({ ...opcoes, schedule: '20 6 * * *', timeZone: FUSO }, async () => {
    try {
      const r = await atualizarChegadas(db, SA_RAPIDAPI_KEY.value())
      if (r.pulou) logger.warn('Chegou no streaming: cota baixa, ficaram as chegadas anteriores')
      else logger.info(`Chegou no streaming: ${r.chegadas} títulos nos últimos 7 dias, ${r.consultas} consultas`)
    } catch (erro) {
      logger.error(`Chegou no streaming falhou (${erro.message})`)
    }
  })

  // admin: gerar agora (logo depois do deploy, sem esperar a rotina) — saídas e chegadas
  exports.saindoDoStreamingAgora = onCall(opcoes, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    try {
      const saidas = await atualizarSaindo(db, SA_RAPIDAPI_KEY.value())
      if (saidas.pulou) return saidas
      const chegadas = await atualizarChegadas(db, SA_RAPIDAPI_KEY.value())
      return { ...saidas, chegadas: chegadas.chegadas || 0, consultas: saidas.consultas + (chegadas.consultas || 0) }
    } catch (erro) {
      throw new HttpsError('unavailable', erro.message)
    }
  })
}

module.exports = { registrar, catalogosDoPais, ultimoDia, diaDe, chaveDoShow, juntarSaidas, juntarChegadas, podarChegadas, MAX_PAGINAS, RESERVA_ROTINA }
