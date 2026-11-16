/*
 * consumoFirestore (chamável, só admin): as leituras, gravações e exclusões do Firestore do
 * projeto inteiro, hora a hora, desde um instante (o início do mês da cota, no Pacífico) — para
 * o painel "Consumo do Firestore" da Visão geral do admin (src/utils/consumoFirestore.js faz as
 * contas). Vem do Cloud Monitoring (as métricas oficiais, poucos minutos de atraso): não gasta
 * leitura do banco.
 *
 *   entrada: { desde: ms }  (no máximo 35 dias atrás)
 *   saída:   { leituras: [[fimDaHora, n]], gravacoes: [...], exclusoes: [...], ate: ms }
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

// uma métrica num intervalo, somada (todas as séries juntas) em janelas de `periodo` segundos
async function serie({ projeto, token, metrica, inicio, fim, periodo }) {
  const pontos = []
  let pagina = ''
  do {
    const q = new URLSearchParams({
      filter: `metric.type="${metrica}"`,
      'interval.startTime': new Date(inicio).toISOString(),
      'interval.endTime': new Date(fim).toISOString(),
      'aggregation.alignmentPeriod': `${periodo}s`,
      'aggregation.perSeriesAligner': 'ALIGN_SUM',
      'aggregation.crossSeriesReducer': 'REDUCE_SUM',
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
        pontos.push([Date.parse(p.interval.endTime), Number(p.value?.int64Value ?? p.value?.doubleValue ?? 0)])
      }
    }
    pagina = dados.nextPageToken || ''
  } while (pagina)
  return pontos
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
    await Promise.all(Object.entries(METRICAS).map(async ([nome, metrica]) => {
      const fechadas = horaCheia > inicio ? await serie({ projeto, token, metrica, inicio, fim: horaCheia, periodo: 3600 }) : []
      // o pedaço da hora atual (precisa de 60 s ou mais para o Monitoring alinhar)
      const resto = agora - horaCheia >= 60_000
        ? await serie({ projeto, token, metrica, inicio: horaCheia, fim: agora, periodo: Math.floor((agora - horaCheia) / 1000) })
        : []
      resultado[nome] = [...fechadas, ...resto].sort((a, b) => a[0] - b[0])
    }))
    return resultado
  })
}

module.exports = { registrar }
