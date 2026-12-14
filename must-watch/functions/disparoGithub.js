/*
 * O DISPARO dos workflows do GitHub pela vigia (dez/2026): o GitHub atrasou em até 16 h e depois parou de disparar
 * os agendamentos do repositório (o lote do DubLanet e a publicação da madrugada ficaram sem rodar). A vigia do
 * DubLanet (vigiaDublanet.js) roda de hora em hora, pontual, no Cloud Scheduler; a cada hora ela dispara:
 *   - o lote do DubLanet automático (lote-dublanet-automatico.yml): a rodada decide sozinha se trabalha (fila, travas
 *     de custo, fórum lento);
 *   - às 04h de Brasília, a publicação (ci.yml com madrugada=true: como a agendada, pula sem nada novo).
 * Os agendamentos do próprio GitHub continuam como reserva (rodar em dobro não estraga: o lote tem a fila de execução
 * e o limite do dia; a publicação pula o que já publicou).
 *
 * O token (segredo DISPARO_GITHUB): fine-grained, só este repositório, Actions: read and write. Vai do segredo do
 * repositório para o Secret Manager na publicação (ci.yml). Recusado (vencido, apagado: 401/403/404) → a vigia avisa
 * o admin no máximo 1 vez por dia (admin/disparo.avisadoEm). Custo: 1–2 pedidos ao GitHub por hora; 0 leituras
 * (1 leitura + 1 gravação só no dia em que avisa).
 */
const REPOSITORIO = 'matheusopedroso/must-watch'
const LOTE = 'lote-dublanet-automatico.yml'
const PUBLICACAO = 'ci.yml'
const HORA_DA_PUBLICACAO = 4 // de Brasília (a vigia roda aos 17 min: 04:17)

const horaEmBrasilia = (agora) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' }).format(agora))
const diaEmBrasilia = (agora) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)

/* o que disparar nesta hora */
function oQueDisparar(agora = Date.now()) {
  const lista = [{ workflow: LOTE, inputs: {} }]
  if (horaEmBrasilia(agora) === HORA_DA_PUBLICACAO) lista.push({ workflow: PUBLICACAO, inputs: { madrugada: 'true' } })
  return lista
}

/* → [{ workflow, ok, status }]; recusado: true quando o token não vale mais (401/403/404) */
async function dispararWorkflows({ token, agora = Date.now(), buscar = (...a) => fetch(...a) } = {}) {
  if (!token) return [{ workflow: '*', ok: false, status: 0, recusado: true }]
  const saida = []
  for (const { workflow, inputs } of oQueDisparar(agora)) {
    const r = await buscar(`https://api.github.com/repos/${REPOSITORIO}/actions/workflows/${workflow}/dispatches`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'must-watch-vigia', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'main', inputs }),
      signal: AbortSignal.timeout(15000),
    }).catch(() => null)
    const status = r?.status || 0
    saida.push({ workflow, ok: status === 204, status, recusado: [401, 403, 404].includes(status) })
  }
  return saida
}

/* o token foi recusado: avisa o admin uma vez por dia (o lote e a publicação ficam parados até trocar o token) */
async function avisarSeRecusado(db, resultados, avisar, agora = Date.now()) {
  if (!resultados.some((r) => r.recusado)) return false
  const ref = db.doc('admin/disparo')
  const dia = diaEmBrasilia(agora)
  if ((await ref.get()).data()?.avisadoEm === dia) return false
  await avisar('O GitHub recusou o token DISPARO_GITHUB (venceu ou foi apagado): o lote do DubLanet e a publicação da madrugada estão parados. Gere um token novo (Actions: read and write, só o must-watch), troque o segredo DISPARO_GITHUB do repositório e publique.')
  await ref.set({ avisadoEm: dia, status: resultados.map((r) => r.status) }, { merge: true })
  return true
}

module.exports = { oQueDisparar, dispararWorkflows, avisarSeRecusado, horaEmBrasilia, LOTE, PUBLICACAO, HORA_DA_PUBLICACAO }
