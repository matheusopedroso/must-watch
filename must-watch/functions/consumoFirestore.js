/*
 * consumoFirestore (chamável, só admin): as leituras, gravações e exclusões do Firestore do
 * projeto inteiro, hora a hora, desde um instante (o início do mês da cota, no Pacífico) — para
 * o painel "Consumo do Firestore" da Visão geral do admin (src/utils/consumoFirestore.js faz as
 * contas). Vem do Cloud Monitoring (as métricas oficiais, poucos minutos de atraso): não gasta
 * leitura do banco.
 *
 *   entrada: { desde: ms, detalhe?: true }  (no máximo 35 dias atrás; detalhe: a prévia das páginas, só a Análise pede)
 *   saída:   { leituras: [[fimDaHora, n]], gravacoes: [...], exclusoes: [...], ate: ms,
 *              previa: { amostra, agentes: [[navegador, n]], rotas: [[tipo, n]], ips: [[ip, n]],
 *                        navegadores: [[user-agent inteiro, n]], exemplos: [caminho] } }
 *   previa: os últimos pedidos da prévia das páginas (o registro de pedidos do Cloud Run, a última
 *   hora, até 1000): QUEM pede (o user-agent) e O QUE pede (o tipo de página), para saber qual robô
 *   e qual página cortar.
 *
 * As horas fechadas vêm alinhadas à hora cheia (ALIGN_SUM de 3600 s com o fim na hora cheia), e
 * o pedaço da hora atual num ponto à parte, para o "hoje" não perder os últimos minutos.
 * Permissão: a conta de serviço das funções precisa ler métricas (o papel padrão "Editor" já
 * tem; se faltar, dê "Monitoring Viewer" a ela no IAM — o erro diz isso).
 */
const METRICAS = {
  leituras: 'firestore.googleapis.com/document/read_count',
  gravacoes: 'firestore.googleapis.com/document/write_count',
  exclusoes: 'firestore.googleapis.com/document/delete_count',
}
const HORA = 3600_000
const MAX_DIAS = 35

async function tokenDoGoogle() {
  const { applicationDefault } = require('firebase-admin/app')
  const { access_token: token } = await applicationDefault().getAccessToken()
  return token
}


/*
 * uma métrica num intervalo, somada em janelas de `periodo` segundos: todas as séries juntas, ou
 * uma por valor de `agruparPor` (então cada ponto leva o nome da série: [fim, n, nome]).
 * alinhar/reduzir: a conta do Monitoring (padrão: somar; o tempo de resposta usa percentil, o
 * espaço ocupado a média); filtro: o que mais restringe (ex.: só as respostas 5xx).
 */
async function serie({ projeto, token, metrica, inicio, fim, periodo, agruparPor = null, nome = null, alinhar = 'ALIGN_SUM', reduzir = 'REDUCE_SUM', filtro = '' }) {
  const pontos = []
  let pagina = ''
  do {
    const q = new URLSearchParams({
      filter: `metric.type="${metrica}"${filtro ? ` AND ${filtro}` : ''}`,
      'interval.startTime': new Date(inicio).toISOString(),
      'interval.endTime': new Date(fim).toISOString(),
      'aggregation.alignmentPeriod': `${periodo}s`,
      'aggregation.perSeriesAligner': alinhar,
      'aggregation.crossSeriesReducer': reduzir,
      ...(agruparPor ? { 'aggregation.groupByFields': agruparPor } : {}),
      ...(pagina ? { pageToken: pagina } : {}),
    })
    const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${projeto}/timeSeries?${q}`, { headers: { Authorization: `Bearer ${token}` } })
    const dados = await r.json().catch(() => ({}))
    if (!r.ok) {
      const { HttpsError } = require('firebase-functions/v2/https')
      if (r.status === 403) {
        throw new HttpsError('permission-denied', 'A conta de serviço das funções não pode ler as métricas: dê a ela o papel "Monitoring Viewer" no IAM do Google Cloud.')
      }
      throw new HttpsError('unavailable', `O Cloud Monitoring respondeu ${r.status}: ${dados?.error?.message || 'sem detalhe'}`)
    }
    for (const s of dados.timeSeries || []) {
      for (const p of s.points || []) {
        // só as janelas que começam dentro do intervalo: o Monitoring alinha as janelas pelo FIM do pedido e devolve
        // também a anterior, que termina no início — um pedaço de antes contado de novo (11/12/2026: o "uso do dia"
        // mostrou 34,3 mil gravações com 15,6 mil reais; a Análise somava as 24 h anteriores às chamadas das funções)
        if (Date.parse(p.interval.endTime) - periodo * 1000 < inicio - 1000) continue
        const n = Number(p.value?.int64Value ?? p.value?.doubleValue ?? 0)
        pontos.push(nome ? [Date.parse(p.interval.endTime), n, nome(s)] : [Date.parse(p.interval.endTime), n])
      }
    }
    pagina = dados.nextPageToken || ''
  } while (pagina)
  return pontos
}

/* o tipo de página pelo caminho (o mesmo recorte da prévia: functions/previaLink.js → rotaDoCaminho) */
function tipoDoCaminho(caminho) {
  const c = String(caminho || '').split('?')[0]
  if (/^\/ator\/mw-/.test(c)) return 'ator (só do app)'
  const m = /^\/([a-z]+)(?:\/|$)/.exec(c)
  if (!m) return c === '/' || c === '' ? 'início' : 'outra'
  const t = m[1]
  if (t === 'titulo') return /^\/titulo\/(filme|serie)\/\d+\/?$/.test(c) ? 'título' : 'título (outro caminho)'
  return t
}

/* o user-agent em poucas palavras: o robô pelo nome, ou o navegador */
function nomeDoAgente(ua = '') {
  const robo = /([A-Za-z][A-Za-z0-9_.-]*(?:bot|crawler|spider|Spider|Bot|Crawler|fetcher|Fetcher|preview|Preview|externalhit|WhatsApp))/.exec(ua)
  if (robo) return robo[1]
  // "(compatible; meta-webindexer/1.1 …)": o nome que o robô dá a si mesmo, mesmo sem "bot" no nome
  const compativel = /compatible;\s*([A-Za-z][A-Za-z0-9_.-]+)\//.exec(ua)
  if (compativel && !/^MSIE$/i.test(compativel[1])) return compativel[1]
  if (/WhatsApp/.test(ua)) return 'WhatsApp'
  if (/HeadlessChrome/.test(ua)) return 'HeadlessChrome'
  if (!ua) return '(sem user-agent)'
  if (/Mobile|Android|iPhone/.test(ua)) return 'navegador (celular)'
  return 'navegador (computador)'
}

async function pedidosDaPrevia({ projeto, token, agora }) {
  const filtro = [
    'resource.type="cloud_run_revision"', 'resource.labels.service_name="previalink"',
    'httpRequest.requestUrl:*', `timestamp>="${new Date(agora - HORA).toISOString()}"`,
  ].join(' AND ')
  const r = await fetch('https://logging.googleapis.com/v2/entries:list', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ resourceNames: [`projects/${projeto}`], filter: filtro, orderBy: 'timestamp desc', pageSize: 1000 }),
  })
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(dados?.error?.message || `Logging ${r.status}`)
  const agentes = new Map()
  const rotas = new Map()
  const ips = new Map()
  const navegadores = new Map() // o user-agent inteiro de quem diz ser navegador (robô disfarçado aparece aqui)
  const exemplos = []
  const somar = (m, k) => m.set(k, (m.get(k) || 0) + 1)
  for (const e of dados.entries || []) {
    const h = e.httpRequest || {}
    let caminho = ''
    try { caminho = new URL(h.requestUrl).pathname } catch { caminho = String(h.requestUrl || '') }
    const agente = nomeDoAgente(h.userAgent)
    somar(agentes, agente)
    if (agente.startsWith('navegador')) somar(navegadores, String(h.userAgent || '').slice(0, 160))
    if (h.remoteIp) somar(ips, h.remoteIp)
    somar(rotas, tipoDoCaminho(caminho))
    if (exemplos.length < 12) exemplos.push(`${h.status || ''} ${caminho} · ${h.remoteIp || ''} · ${String(h.userAgent || '').slice(0, 90)}`)
  }
  const ordem = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 10)
  return {
    amostra: (dados.entries || []).length, agentes: ordem(agentes), rotas: ordem(rotas),
    ips: ordem(ips), navegadores: ordem(navegadores).slice(0, 5), exemplos,
  }
}

function registrar(exports, { REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')

  exports.consumoFirestore = onCall({ ...REGION_OPTIONS, timeoutSeconds: 60, memory: '256MiB' }, async (request) => {
    adminRequired(request, 'Só o admin vê o consumo do Firestore.')
    const agora = Date.now()
    const desde = Number(request.data?.desde)
    if (!Number.isFinite(desde) || desde >= agora || agora - desde > MAX_DIAS * 24 * HORA) {
      throw new HttpsError('invalid-argument', 'Período inválido.')
    }
    const projeto = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId
    const token = await tokenDoGoogle()
    const horaCheia = Math.floor(agora / HORA) * HORA
    const inicio = Math.floor(desde / HORA) * HORA
    const resultado = { ate: agora }
    await Promise.all([...Object.entries(METRICAS).map(async ([nome, metrica]) => {
      const fechadas = horaCheia > inicio ? await serie({ projeto, token, metrica, inicio, fim: horaCheia, periodo: 3600 }) : []
      // o pedaço da hora atual (precisa de 60 s ou mais para o Monitoring alinhar)
      const resto = agora - horaCheia >= 60_000
        ? await serie({ projeto, token, metrica, inicio: horaCheia, fim: agora, periodo: Math.floor((agora - horaCheia) / 1000) })
        : []
      resultado[nome] = [...fechadas, ...resto].sort((a, b) => a[0] - b[0])
    }),
    // o detalhe (quem pede as páginas) só para a Análise: a Visão geral só mostra a cota.
    // As funções (chamadas, erros, tempo) vêm de functions/analiseProjeto.js
    ...(request.data?.detalhe ? [
      pedidosDaPrevia({ projeto, token, agora }).then((p) => { resultado.previa = p }).catch((e) => { resultado.previa = { erro: e.message } }),
    ] : [])])
    return resultado
  })
}

module.exports = { registrar, tipoDoCaminho, nomeDoAgente, serie, tokenDoGoogle, projetoAtual: () => process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId }
