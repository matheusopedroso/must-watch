/*
 * Saúde do beta na Visão geral do admin: os números que dizem se o app está vivo, calculados UMA
 * vez por dia pelo servidor e guardados em `admin/resumo` (o painel faz 1 leitura).
 *
 *   ativos      quem abriu o app nos últimos 7 dias, e nos 7 anteriores (para comparar)
 *   porDia      quantas pessoas abriram o app em cada um dos últimos 14 dias (o gráfico)
 *   novos       quem resgatou convite nos últimos 7 dias, e nos 7 anteriores
 *   retencao    de quem entrou há 7–30 dias, quantos % usaram na última semana
 *   satisfacao  o NPS e quantas respostas
 *   documentos  dublador ou índice da Busca acima de 50% de 1 MB (de indices/saude, a rotina de domingo)
 *
 * Fonte: os resgates dos convites (convites/), os dias de uso que o app anota
 * (usuarios/{uid}/configuracoes/uso) e as respostas de satisfação. Custo por rodada: os convites
 * + 1 leitura por testador + as respostas + indices/saude — uma vez por dia, ou quando o admin toca em "Atualizar".
 */
const { resgatesDosConvites } = require('./convites')
const { diaLocal } = require('./testadores')
const { documentosGrandes } = require('./avisosAdmin')

const DIA = 24 * 60 * 60 * 1000

/* uma pessoa usou o app em algum dia de [inicio, fim) dias atrás? (0 = hoje) */
function usouEntre(dias, agora, inicio, fim) {
  for (let i = inicio; i < fim; i++) if (dias.has(diaLocal(agora - i * DIA))) return true
  return false
}

/* NPS de uma lista de notas (0–10): % promotores (9–10) − % detratores (0–6) */
function nps(notas = []) {
  const validas = notas.filter((n) => Number.isInteger(n) && n >= 0 && n <= 10)
  if (!validas.length) return { nps: null, respostas: 0 }
  const pct = (n) => Math.round((n / validas.length) * 100)
  return {
    nps: pct(validas.filter((n) => n >= 9).length) - pct(validas.filter((n) => n <= 6).length),
    respostas: validas.length,
  }
}

/* resgates [{ uid, em }], usos Map(uid → { dias: ['AAAA-MM-DD'] }), notas [0–10] → o resumo */
function resumoDoBeta({ resgates = [], usos = new Map(), notas = [], agora = Date.now() } = {}) {
  const diasDe = (uid) => new Set(Array.isArray(usos.get(uid)?.dias) ? usos.get(uid).dias : [])
  const pessoas = resgates.map((r) => ({ ...r, dias: diasDe(r.uid) }))

  const porDia = Array.from({ length: 14 }, (_, i) => {
    const dia = diaLocal(agora - (13 - i) * DIA)
    return { dia, pessoas: pessoas.filter((p) => p.dias.has(dia)).length }
  })
  const entrouHa = (p) => (Number(p.em) ? (agora - Number(p.em)) / DIA : Infinity)
  const veteranos = pessoas.filter((p) => entrouHa(p) >= 7 && entrouHa(p) <= 30)
  const voltaram = veteranos.filter((p) => usouEntre(p.dias, agora, 0, 7)).length
  const ultimos7 = porDia.slice(7).map((d) => d.pessoas)

  return {
    testadores: pessoas.length,
    ativos: {
      semana: pessoas.filter((p) => usouEntre(p.dias, agora, 0, 7)).length,
      anterior: pessoas.filter((p) => usouEntre(p.dias, agora, 7, 14)).length,
    },
    mediaPorDia: Math.round((ultimos7.reduce((s, n) => s + n, 0) / 7) * 10) / 10,
    porDia,
    novos: {
      semana: pessoas.filter((p) => entrouHa(p) < 7).length,
      anterior: pessoas.filter((p) => entrouHa(p) >= 7 && entrouHa(p) < 14).length,
    },
    retencao: veteranos.length ? { pct: Math.round((voltaram / veteranos.length) * 100), base: veteranos.length } : null,
    satisfacao: nps(notas),
    atualizadoEm: agora,
  }
}

async function calcularResumo(db, agora = Date.now()) {
  const [convites, respostas, saude] = await Promise.all([
    db.collection('convites').get(),
    db.collection('satisfacao').get(),
    db.collection('indices').doc('saude').get(), // 1 leitura: o aviso de documento grande vai junto no resumo
  ])
  const resgates = resgatesDosConvites(convites.docs)
  const usos = new Map()
  for (let i = 0; i < resgates.length; i += 300) {
    const lote = resgates.slice(i, i + 300)
    const docs = await db.getAll(...lote.map((r) => db.doc(`usuarios/${r.uid}/configuracoes/uso`)))
    docs.forEach((d, j) => { if (d.exists) usos.set(lote[j].uid, d.data()) })
  }
  const notas = respostas.docs.map((d) => Number(d.data()?.nota))
  const resumo = resumoDoBeta({ resgates, usos, notas, agora })
  resumo.documentos = documentosGrandes(saude.data() || {}).slice(0, 5)
  await db.collection('admin').doc('resumo').set(resumo)
  return resumo
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')

  // todo dia cedo: o painel já abre com o dia anterior fechado
  exports.resumoAdminDiario = onSchedule({ ...REGION_OPTIONS, schedule: '0 6 * * *', timeZone: 'America/Sao_Paulo' }, async () => {
    try {
      const r = await calcularResumo(db)
      logger.info(`Resumo do beta: ${r.ativos.semana} ativos de ${r.testadores}`)
    } catch (erro) {
      logger.error(`Resumo do beta falhou (${erro.message})`)
    }
  })

  // admin: "Atualizar agora" na Visão geral
  exports.resumoAdminAgora = onCall({ ...REGION_OPTIONS, timeoutSeconds: 60 }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    return calcularResumo(db)
  })
}

module.exports = { registrar, resumoDoBeta, nps, usouEntre }
