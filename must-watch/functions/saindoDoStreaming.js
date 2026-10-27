/*
 * "Saindo do streaming" (faixa da Início): os títulos que saem dos catálogos de ASSINATURA e GRÁTIS
 * do Brasil nos próximos 30 dias, pela Streaming Availability (/changes, change_type=expiring).
 *
 * Toda segunda às 6h10 (e no "Atualizar agora" do admin, em Sistema → Integrações):
 *   1 consulta  /countries/br       os serviços do Brasil → os catálogos (netflix.subscription…)
 *   1 por página /changes           25 saídas por página, da mais próxima para a mais distante
 * Normalmente 6 a 10 páginas (no máximo MAX_PAGINAS): ~40 consultas por mês da cota de 1.000, que
 * é a mesma do "Onde assistir com links" (functions/streamingApi.js). Ele tem a preferência: com
 * menos de RESERVA_ROTINA sobrando, a rotina não consulta (fica o índice da semana anterior).
 *
 *   indices/saindoDoStreaming → { atualizadoEm, completo, itens: { 'filme:123': [{ s, d }] } }
 *     s  o nome do serviço ("Netflix")
 *     d  o ÚLTIMO dia no catálogo, "AAAA-MM-DD" no horário de Brasília
 * Aluguel, compra e canais (addon) ficam de fora: sair da loja não é perder o título.
 * O app lê 1 vez por aparelho por dia e cruza com o Quero ver e as listas no próprio aparelho
 * (utils/saindoDoStreaming.js). Testes em tests/saindo-do-streaming.test.mjs.
 */
const { API, cabecalhos, lerCota, anotarCota } = require('./streamingApi')

const MAX_PAGINAS = 16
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

/*
 * Junta uma página de /changes em `itens` ({ chave: [{ s, d }] }): um serviço por título (o dia
 * mais próximo), do que sai primeiro para o que sai depois. Devolve o próprio `itens`.
 */
function juntarSaidas(itens, pagina) {
  const shows = pagina?.shows || {}
  for (const c of pagina?.changes || []) {
    if (c?.changeType !== 'expiring' || c.itemType !== 'show' || !TIPOS_QUE_CONTAM.includes(c.streamingOptionType)) continue
    const chave = chaveDoShow(shows[c.showId])
    const d = ultimoDia(c.timestamp)
    const s = String(c.service?.name || c.service?.id || '').slice(0, 40)
    if (!chave || !d || !s) continue
    const lista = itens[chave] || (itens[chave] = [])
    const atual = lista.find((x) => x.s === s)
    if (atual) atual.d = atual.d < d ? atual.d : d
    else lista.push({ s, d })
    lista.sort((a, b) => a.d.localeCompare(b.d) || a.s.localeCompare(b.s))
  }
  return itens
}

async function atualizarSaindo(db, chave, agora = Date.now()) {
  if ((await lerCota(db)) < RESERVA_ROTINA) return { pulou: 'cota' }
  const headers = cabecalhos(chave)
  const pedir = (caminho) => fetch(`${API}${caminho}`, { headers, signal: AbortSignal.timeout(20_000) })

  const rPais = await pedir('/countries/br?output_language=en')
  anotarCota(db, rPais)
  if (!rPais.ok) throw new Error(`Streaming Availability ${rPais.status} (países)`)
  const catalogos = catalogosDoPais(await rPais.json())
  if (!catalogos.length) throw new Error('Nenhum catálogo do Brasil na resposta')

  const de = Math.floor(agora / 1000)
  const itens = {}
  let cursor = null
  let paginas = 0
  let mais = true
  while (mais && paginas < MAX_PAGINAS) {
    const params = new URLSearchParams({
      country: 'br', change_type: 'expiring', item_type: 'show', catalogs: catalogos.join(','),
      from: String(de), to: String(de + JANELA_DIAS * 86_400), order_direction: 'asc', output_language: 'en',
    })
    if (cursor) params.set('cursor', cursor)
    const r = await pedir(`/changes?${params}`)
    paginas++
    const sobra = anotarCota(db, r)
    if (!r.ok) {
      // a 1ª página falhou: não troca o índice da semana passada por um vazio
      if (paginas === 1) throw new Error(`Streaming Availability ${r.status}`)
      break
    }
    const pagina = await r.json()
    juntarSaidas(itens, pagina)
    cursor = pagina?.nextCursor || null
    mais = Boolean(pagina?.hasMore && cursor)
    if (sobra !== null && sobra < RESERVA_ROTINA) break
  }

  await db.collection('indices').doc('saindoDoStreaming').set({ atualizadoEm: agora, completo: !mais, itens })
  return { titulos: Object.keys(itens).length, consultas: paginas + 1, completo: !mais }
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

  // admin: gerar agora (logo depois do deploy, sem esperar a segunda)
  exports.saindoDoStreamingAgora = onCall(opcoes, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    try {
      return await atualizarSaindo(db, SA_RAPIDAPI_KEY.value())
    } catch (erro) {
      throw new HttpsError('unavailable', erro.message)
    }
  })
}

module.exports = { registrar, catalogosDoPais, ultimoDia, chaveDoShow, juntarSaidas, MAX_PAGINAS, RESERVA_ROTINA }
