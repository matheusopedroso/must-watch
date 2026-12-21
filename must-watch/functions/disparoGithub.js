/*
 * O DISPARO dos workflows do GitHub pela vigia (dez/2026): o GitHub atrasou em até 16 h e depois parou de disparar
 * os agendamentos do repositório (o lote do DubLanet e a publicação da madrugada ficaram sem rodar). A vigia do
 * DubLanet (vigiaDublanet.js) roda de hora em hora, pontual, no Cloud Scheduler, e dispara pela AGENDA (Brasília):
 *   - toda hora, o lote do DubLanet automático (lote-dublanet-automatico.yml): a rodada decide sozinha se trabalha
 *     (fila, travas de custo, fórum lento);
 *   - às 04h, a publicação (ci.yml com madrugada=true: como a agendada, pula sem nada novo);
 *   - segunda 02h, o índice do DubLanet (dublanet.yml, o incremental: completo=false);
 *   - domingo, terça e quinta 06h, as fotos da wiki (fotos-wiki.yml, a passada incremental: tudo=false);
 *   - terça 07h, a fila do lote (simular-lote-dublanet.yml, guardar a fila, sem amostra), depois do índice novo.
 * Os campos são os da execução agendada (disparada à mão, cada uma faria a versão completa).
 * Os agendamentos do próprio GitHub continuam como reserva (rodar em dobro não estraga: o lote tem a fila de execução
 * e o limite do dia; a publicação pula o que já publicou).
 *
 * O token (segredo DISPARO_GITHUB): fine-grained, só este repositório, Actions: read and write. Vai do segredo do
 * repositório para o Secret Manager na publicação (ci.yml). O GitHub recusou (token vencido ou apagado, o workflow
 * quebrado — 422 —, qualquer resposta que não seja 204) → a vigia avisa o admin no máximo 1 vez por dia. O token vai
 * vencer em até AVISO_DE_VENCIMENTO dias (o GitHub diz a data em cada resposta: github-authentication-token-expiration)
 * → avisa também, 1 vez por dia. Custo: 1–2 pedidos ao GitHub por hora; 0 leituras (admin/disparo: 1 leitura +
 * 1 gravação só no dia em que avisa).
 */
const REPOSITORIO = 'matheusopedroso/must-watch'
const LOTE = 'lote-dublanet-automatico.yml'
const PUBLICACAO = 'ci.yml'
const HORA_DA_PUBLICACAO = 4 // de Brasília (a vigia roda no relógio, no quarto de hora das :15: 04:15)
// dias: 0 = domingo … 6 = sábado (Brasília); sem dias = todo dia; sem horas = toda hora
const AGENDA = [
  { workflow: LOTE, inputs: {} },
  { workflow: PUBLICACAO, horas: [HORA_DA_PUBLICACAO], inputs: { madrugada: 'true' } },
  { workflow: 'dublanet.yml', dias: [1], horas: [2], inputs: { completo: 'false' } },
  { workflow: 'fotos-wiki.yml', dias: [0, 2, 4], horas: [6], inputs: { tudo: 'false' } },
  { workflow: 'simular-lote-dublanet.yml', dias: [2], horas: [7], inputs: { guardar_fila: 'true', max: '0', amostra: '0' } },
]
const AVISO_DE_VENCIMENTO = 14 // dias antes de o token vencer

const horaEmBrasilia = (agora) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' }).format(agora))
const DIAS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const diaDaSemanaEmBrasilia = (agora) => DIAS[new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(agora)]
const diaEmBrasilia = (agora) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)

/* o que disparar nesta hora (pela AGENDA) */
function oQueDisparar(agora = Date.now()) {
  const hora = horaEmBrasilia(agora)
  const dia = diaDaSemanaEmBrasilia(agora)
  return AGENDA.filter((a) => (!a.horas || a.horas.includes(hora)) && (!a.dias || a.dias.includes(dia)))
    .map(({ workflow, inputs }) => ({ workflow, inputs }))
}

/* → [{ workflow, ok, status, recusado, expira }]; recusado: o GitHub respondeu e não foi 204; expira: ms (o vencimento do token) */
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
    const vence = Date.parse(String(r?.headers?.get?.('github-authentication-token-expiration') || '').replace(/^(\S+) (\S+) (\S+)$/, '$1T$2$3').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
    // sem resposta (a rede): não é recusa — tenta de novo na próxima hora
    saida.push({ workflow, ok: status === 204, status, recusado: status > 0 && status !== 204, expira: Number.isFinite(vence) ? vence : null })
  }
  return saida
}

/*
 * Avisa o admin, no máximo 1 vez por dia: o GitHub recusou o disparo (o lote e a publicação param até resolver) ou o
 * token vence em até AVISO_DE_VENCIMENTO dias. → a mensagem enviada ou null
 */
const RENOVAR = 'Gere um token novo (Actions: read and write, só o must-watch), troque o segredo DISPARO_GITHUB do repositório e publique.'
function mensagemDoDisparo(resultados, agora = Date.now()) {
  const recusado = resultados.find((r) => r.recusado)
  if (recusado) {
    const motivo = [401, 403, 404].includes(recusado.status) ? 'o token venceu ou foi apagado' : `respondeu ${recusado.status} para ${recusado.workflow}`
    return `O GitHub recusou o disparo da vigia (${motivo}): o lote do DubLanet, a publicação da madrugada e as tarefas semanais (índice do DubLanet, fotos da wiki, fila do lote) estão parados. ${[401, 403, 404].includes(recusado.status) ? RENOVAR : 'Confira o workflow no GitHub.'}`
  }
  const expira = resultados.map((r) => r.expira).find(Boolean)
  const dias = expira ? Math.ceil((expira - agora) / 86_400_000) : null
  if (dias != null && dias <= AVISO_DE_VENCIMENTO) return `O token DISPARO_GITHUB vence em ${Math.max(dias, 0)} ${dias === 1 ? 'dia' : 'dias'}: depois disso, o lote do DubLanet, a publicação da madrugada e as tarefas semanais param. ${RENOVAR}`
  return null
}

async function avisarSeRecusado(db, resultados, avisar, agora = Date.now()) {
  const mensagem = mensagemDoDisparo(resultados, agora)
  if (!mensagem) return false
  const ref = db.doc('admin/disparo')
  const dia = diaEmBrasilia(agora)
  if ((await ref.get()).data()?.avisadoEm === dia) return false
  await avisar(mensagem)
  await ref.set({ avisadoEm: dia, status: resultados.map((r) => r.status), expira: resultados.map((r) => r.expira).find(Boolean) || null }, { merge: true })
  return true
}

module.exports = { AGENDA, oQueDisparar, dispararWorkflows, avisarSeRecusado, mensagemDoDisparo, horaEmBrasilia, LOTE, PUBLICACAO, HORA_DA_PUBLICACAO, AVISO_DE_VENCIMENTO }
