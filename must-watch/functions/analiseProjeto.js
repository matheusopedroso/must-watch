/*
 * analiseProjeto (chamável, só admin): o resto da Admin → Análise, além do Firestore
 * (functions/consumoFirestore.js). Vem do Cloud Monitoring e do registro do Cloud Run: não gasta
 * leitura do banco.
 *
 *   saída: {
 *     funcoes: [{ nome, chamadas, erros, p50, p95, segundos }] | null   (últimas 24 h, as mais chamadas primeiro)
 *              erros: as respostas 5xx; p50/p95: o tempo de resposta em ms (a metade e 95% respondem
 *              até ele); segundos: o tempo de instância cobrado
 *     erros:   [{ funcao, mensagem, n, ultima }] | { erro }              (as mensagens de erro mais repetidas, 24 h)
 *     storage: { bytes, objetos, baixados: [[fimDoDia, bytes]] } | { erro }  (o espaço hoje; o download dia a dia, 30 dias)
 *     ate: ms
 *   }
 * Cada parte falha sozinha (sem permissão, métrica sem dado): a tela mostra o que veio.
 * As contas da tela: src/utils/analiseProjeto.js.
 */
const { serie, tokenDoGoogle, projetoAtual } = require('./consumoFirestore')

const HORA = 3600_000
const DIA = 24 * HORA
const POR_SERVICO = { agruparPor: 'resource.label.service_name', nome: (s) => s.resource?.labels?.service_name }

/* uma métrica do Cloud Run nas últimas 24 h, um número por função: Map(nome → n) */
async function porFuncao(base, metrica, extra = {}) {
  const pontos = await serie({ ...base, metrica, inicio: base.agora - DIA, fim: base.agora, periodo: DIA / 1000, ...POR_SERVICO, ...extra })
  const total = new Map()
  for (const [, n, nome] of pontos) if (nome) total.set(nome, (total.get(nome) || 0) + n)
  return total
}

async function funcoes(base) {
  const [chamadas, erros, p50, p95, segundos] = await Promise.all([
    porFuncao(base, 'run.googleapis.com/request_count'),
    porFuncao(base, 'run.googleapis.com/request_count', { filtro: 'metric.label.response_code_class="5xx"' }).catch(() => new Map()),
    porFuncao(base, 'run.googleapis.com/request_latencies', { alinhar: 'ALIGN_DELTA', reduzir: 'REDUCE_PERCENTILE_50' }).catch(() => new Map()),
    porFuncao(base, 'run.googleapis.com/request_latencies', { alinhar: 'ALIGN_DELTA', reduzir: 'REDUCE_PERCENTILE_95' }).catch(() => new Map()),
    porFuncao(base, 'run.googleapis.com/container/billable_instance_time').catch(() => new Map()),
  ])
  const nomes = new Set([...chamadas.keys(), ...segundos.keys()])
  return [...nomes].map((nome) => ({
    nome,
    chamadas: Math.round(chamadas.get(nome) || 0),
    erros: Math.round(erros.get(nome) || 0),
    p50: p50.has(nome) ? Math.round(p50.get(nome)) : null,
    p95: p95.has(nome) ? Math.round(p95.get(nome)) : null,
    segundos: Math.round(segundos.get(nome) || 0),
  })).sort((a, b) => b.chamadas - a.chamadas)
}

/* a mensagem de um registro de erro, sem números que mudam a cada vez (ids, tempos): junta as iguais */
function mensagemDoRegistro(e = {}) {
  const texto = e.textPayload || e.jsonPayload?.message || e.jsonPayload?.error?.message || e.protoPayload?.status?.message
    || (e.httpRequest?.status ? `HTTP ${e.httpRequest.status} ${e.httpRequest.requestMethod || ''} ${(() => { try { return new URL(e.httpRequest.requestUrl).pathname } catch { return '' } })()}` : '')
    || ''
  return String(texto).split('\n')[0].trim().slice(0, 200) || '(sem mensagem)'
}
const chaveDaMensagem = (m) => m.replace(/\b[0-9a-f]{16,}\b/gi, '…').replace(/\d+/g, '#').toLowerCase()

/* os erros mais repetidos nas últimas 24 h (até 500 registros de severidade ERROR ou pior) */
async function erros({ projeto, token, agora }) {
  const filtro = [
    'resource.type="cloud_run_revision"', 'severity>=ERROR', `timestamp>="${new Date(agora - DIA).toISOString()}"`,
  ].join(' AND ')
  const r = await fetch('https://logging.googleapis.com/v2/entries:list', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ resourceNames: [`projects/${projeto}`], filter: filtro, orderBy: 'timestamp desc', pageSize: 500 }),
  })
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(dados?.error?.message || `Logging ${r.status}`)
  const grupos = new Map()
  for (const e of dados.entries || []) {
    const funcao = e.resource?.labels?.service_name || '?'
    const mensagem = mensagemDoRegistro(e)
    const chave = `${funcao}|${chaveDaMensagem(mensagem)}`
    const g = grupos.get(chave) || grupos.set(chave, { funcao, mensagem, n: 0, ultima: Date.parse(e.timestamp) || 0 }).get(chave)
    g.n++
  }
  return [...grupos.values()].sort((a, b) => b.n - a.n).slice(0, 15)
}

/* o Storage: o espaço ocupado (a última medida do dia) e o download por dia nos últimos 30 dias */
async function storage(base) {
  const [espaco, objetos, baixados] = await Promise.all([
    serie({ ...base, metrica: 'storage.googleapis.com/storage/total_bytes', inicio: base.agora - 3 * DIA, fim: base.agora, periodo: DIA / 1000, alinhar: 'ALIGN_MEAN' }),
    serie({ ...base, metrica: 'storage.googleapis.com/storage/object_count', inicio: base.agora - 3 * DIA, fim: base.agora, periodo: DIA / 1000, alinhar: 'ALIGN_MEAN' }).catch(() => []),
    serie({ ...base, metrica: 'storage.googleapis.com/network/sent_bytes_count', inicio: base.agora - 30 * DIA, fim: base.agora, periodo: DIA / 1000 }).catch(() => []),
  ])
  const ultimo = (pontos) => [...pontos].sort((a, b) => b[0] - a[0])[0]?.[1] ?? null
  return { bytes: ultimo(espaco), objetos: ultimo(objetos), baixados: baixados.sort((a, b) => a[0] - b[0]) }
}

function registrar(exports, { REGION_OPTIONS }) {
  const { onCall } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')

  exports.analiseProjeto = onCall({ ...REGION_OPTIONS, timeoutSeconds: 60, memory: '256MiB' }, async (request) => {
    adminRequired(request, 'Só o admin vê a análise do projeto.')
    const agora = Date.now()
    const base = { projeto: projetoAtual(), token: await tokenDoGoogle(), agora }
    const [f, e, s] = await Promise.allSettled([funcoes(base), erros(base), storage(base)])
    return {
      ate: agora,
      funcoes: f.status === 'fulfilled' ? f.value : null,
      erros: e.status === 'fulfilled' ? e.value : { erro: e.reason?.message || 'falhou' },
      storage: s.status === 'fulfilled' ? s.value : { erro: s.reason?.message || 'falhou' },
    }
  })
}

module.exports = { registrar, mensagemDoRegistro, chaveDaMensagem }
