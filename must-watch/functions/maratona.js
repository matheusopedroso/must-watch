/*
 * Plano de maratona (src/utils/maratona.js): de hora em hora, os planos com aviso nesta hora
 * (de Brasília) recebem o do dia — "Ruptura · hoje: T2E4 e E5". Plano cumprido ou vencido avisa
 * uma última vez e sai.
 * Custos por hora: 1 consulta (os planos desta hora); por plano: as leituras dos episódios dele
 * que você viu (só os do plano), os aparelhos e 1 gravação (o "já avisei hoje").
 */
const { aparelhosDoUsuario, enviar, soOsTokens } = require('./notificacoes')
const { avisoDoDia, diaEm, horaEm } = require('./gerado/dublagem.cjs')

const chaveDoEpisodio = (serieChave, ep) => `${serieChave}:s${ep.t}e${ep.e}`

/* os episódios do plano que faltam e quantos dele você viu hoje (usuarios/{uid}/episodiosVistos) */
async function progressoDoPlano(db, plano, hoje) {
  const episodios = Array.isArray(plano.episodios) ? plano.episodios : []
  if (!episodios.length) return { faltam: [], vistosHoje: 0 }
  const refs = episodios.map((ep) => db.collection('usuarios').doc(plano.uid).collection('episodiosVistos')
    .doc(encodeURIComponent(chaveDoEpisodio(plano.serieChave, ep))))
  const snaps = await db.getAll(...refs)
  const faltam = []
  let vistosHoje = 0
  snaps.forEach((s, i) => {
    const d = s.exists ? s.data() : null
    const visto = Boolean(d?.quando) && d.removido !== true
    if (!visto) faltam.push(episodios[i])
    else if (diaEm(Number(d.quando)) === hoje) vistosHoje++
  })
  return { faltam, vistosHoje }
}

async function executarMaratonas(db, messaging, logger, agora = Date.now()) {
  const hoje = diaEm(agora)
  const hora = horaEm(agora)
  const planos = await db.collection('maratonas').where('hora', '==', hora).get()
  let avisados = 0
  for (const doc of planos.docs) {
    const plano = doc.data()
    if (plano.ultimoAviso === hoje) continue
    try {
      const { faltam, vistosHoje } = await progressoDoPlano(db, plano, hoje)
      const aviso = avisoDoDia(plano, faltam, hoje, vistosHoje)
      if (aviso) {
        const tokens = soOsTokens(await aparelhosDoUsuario(db, plano.uid))
        await enviar(db, messaging, tokens, { titulo: aviso.titulo, corpo: aviso.corpo, link: aviso.link, tag: `maratona-${plano.serieId}`, icone: plano.poster ? `https://image.tmdb.org/t/p/w185${plano.poster}` : undefined }, logger)
        avisados++
      }
      if (aviso && aviso.acao !== 'avisar') await doc.ref.delete()
      else await doc.ref.update({ ultimoAviso: hoje })
    } catch (erro) {
      logger?.warn?.(`Maratona ${doc.id}: ${erro.message}`)
    }
  }
  return { planos: planos.size, avisados }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { getMessaging } = require('firebase-admin/messaging')
  const { logger } = require('firebase-functions')
  exports.avisosMaratona = onSchedule(
    { ...REGION_OPTIONS, schedule: '0 * * * *', timeZone: 'America/Sao_Paulo', timeoutSeconds: 300 },
    async () => {
      try {
        const r = await executarMaratonas(db, getMessaging(), logger)
        if (r.planos) logger.info(`Maratonas: ${r.planos} plano(s) nesta hora, ${r.avisados} aviso(s)`)
      } catch (erro) {
        logger.error(`Maratonas: rotina falhou (${erro.message})`)
      }
    },
  )
}

module.exports = { registrar, executarMaratonas, progressoDoPlano }
