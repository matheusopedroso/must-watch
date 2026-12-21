/*
 * O relógio das rotinas (agenda.js; 21/12/2026): 2 tarefas no Cloud Scheduler em vez de 14 (cada uma custa
 * US$ 0,10 por mês; 3 são grátis por conta). Os nomes antigos (avisosEspeciais, vigiarDublanet…) não existem
 * mais como funções: o CI apaga as que sobraram antes de publicar (.github/workflows/ci.yml).
 *   relogio          a cada 15 min: as leves cujo horário cai neste quarto de hora, em paralelo
 *   rotinaDeDomingo  domingo 03:30: as de 2 GiB (cópia de segurança, reconstrução dos estúdios), em sequência
 * Registrado por último no index.js: os segredos de cada tarefa são os das rotinas que os módulos agendaram.
 */
const { devidasNoQuarto, FUSO } = require('./agenda')

const resumir = (r) => r.map((x) => `${x.nome} ${x.ok ? 'ok' : 'FALHOU'} (${Math.round(x.ms / 1000)} s)`).join(' · ')

function registrar(exports, { REGION_OPTIONS, agenda }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { logger } = require('firebase-functions')

  exports.relogio = onSchedule({
    ...REGION_OPTIONS, schedule: '*/15 * * * *', timeZone: FUSO, timeoutSeconds: 1800, memory: '1GiB',
    secrets: agenda.segredos(agenda.leves()),
  }, async (evento) => {
    // o quarto de hora do disparo (scheduleTime), não o da hora em que a função acordou
    const devidas = devidasNoQuarto(agenda.leves(), evento?.scheduleTime ? new Date(evento.scheduleTime) : new Date())
    if (!devidas.length) return
    const r = await agenda.rodar(devidas, { emParalelo: true, log: logger })
    logger.info(`[relógio] ${resumir(r)}`)
  })

  exports.rotinaDeDomingo = onSchedule({
    ...REGION_OPTIONS, schedule: 'every sunday 03:30', timeZone: FUSO, timeoutSeconds: 1800, memory: '2GiB',
    secrets: agenda.segredos(agenda.pesadas()),
  }, async () => {
    const r = await agenda.rodar(agenda.pesadas(), { emParalelo: false, log: logger })
    logger.info(`[domingo] ${resumir(r)}`)
  })
}

module.exports = { registrar, resumir }
