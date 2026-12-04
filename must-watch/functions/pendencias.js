/*
 * Pendências da importação: as linhas da ficha (ou da wiki) cujo ator não estava no elenco do
 * TMDB quando o admin importou (utils/pendenciasDublagem.js). Todo dia às 5h45 a rotina:
 *   1. lê indices/pendencias (1 leitura) e pega as obras conferidas há mais tempo (até 150);
 *   2. busca o elenco de cada uma no TMDB (com o personagem);
 *   3. só onde algo casou: numa transação, lê pendencias/{chave} e dublagens/{chave}, grava os
 *      atores certos com as MESMAS gravações do app e do editor (montarGravacoesDublagem, via
 *      editores.js → gravacoesDoEditor), marcados como "automatica" (Auditoria → Para conferir);
 *      os parecidos e os atores que já têm voz viram sugestão para o admin;
 *   4. grava o índice uma vez, com a data da visita de cada obra.
 * Custo do dia sem nada resolvido: 1 leitura + 1 gravação. pendenciasAgora: o admin roda na hora.
 * Testes da regra em tests/pendencias-dublagem.test.mjs.
 */
const { planejarPendencias, aplicarPlano, aplicarNoIndicePendencias, obrasParaConferir, rotearGravacoesDoDublador } = require('./gerado/dublagem.cjs')
const { lerRegistroDePartes } = require('./indiceDublador')
const { buscarObraNoTmdb, gravacoesDoEditor } = require('./editores')

const MAXIMO_POR_DIA = 150
const SIMULTANEAS = 5

const elencoEmLista = (elenco) => [...elenco].map(([id, v]) => ({ id, ...v }))

/* grava o que casou numa obra e atualiza as pendências dela → { itens, gravados, sugeridos } */
// partesDe(id): quantas partes cada dublador tem (indiceDublador.js; sem ela, lê o registro — 1 leitura)
async function resolverObra(db, FieldValue, chave, obra, elenco, agora, partesDe = null) {
  const partes = partesDe || await lerRegistroDePartes(db)
  return db.runTransaction(async (t) => {
    const refPendencias = db.doc(`pendencias/${chave}`)
    const refObra = db.doc(`dublagens/${chave}`)
    const [snapPendencias, snapObra] = await Promise.all([t.get(refPendencias), t.get(refObra)])
    if (!snapPendencias.exists) return { itens: [], gravados: 0, sugeridos: 0 }
    const itens = snapPendencias.data().itens || []
    const atual = snapObra.exists ? snapObra.data() : null
    const comVoz = new Set(Object.entries(atual?.atores || {}).filter(([, v]) => (v?.lista || []).length).map(([id]) => id))
    const plano = planejarPendencias(itens, elenco, comVoz)

    const entradas = plano.gravar.map(({ item, ator }) => ({ ator, lista: item.lista, anteriores: [] }))
    if (entradas.length) {
      const conferido = { entradas, ficha: null, fonte: null }
      // obra já conferida pelo admin continua conferida; as outras entram em "Para conferir"
      const mais = atual?.revisao?.status === 'conferida' ? {} : { revisao: 'automatica' }
      const apagar = FieldValue.delete()
      // quem já existe não é renomeado: confere antes de gravar (todas as leituras antes das gravações)
      const previa = gravacoesDoEditor(chave, conferido, obra, atual, new Set(), apagar, agora, mais)
      const refsPessoas = previa.map(([c]) => c).filter((c) => c.startsWith('dubladores/') || c.startsWith('atoresDublados/')).map((c) => db.doc(c))
      const snaps = refsPessoas.length ? await t.getAll(...refsPessoas) : []
      const existentes = new Set(snaps.filter((s) => s.exists).map((s) => s.ref.path))
      for (const [caminho, valor] of rotearGravacoesDoDublador(gravacoesDoEditor(chave, conferido, obra, atual, existentes, apagar, agora, mais), partes)) {
        t.set(db.doc(caminho), valor, { merge: true })
      }
    }

    const restantes = aplicarPlano(itens, plano)
    if (restantes.length) t.set(refPendencias, { ...snapPendencias.data(), itens: restantes, atualizadoEm: agora })
    else t.delete(refPendencias)
    return { itens: restantes, gravados: entradas.length, sugeridos: plano.sugerir.filter(({ item }) => !item.sugestao).length }
  })
}

async function conferirPendencias(db, chaveTmdb, { FieldValue, logger = console, agora = Date.now(), maximo = MAXIMO_POR_DIA } = {}) {
  const refIndice = db.doc('indices/pendencias')
  const snap = await refIndice.get()
  const obras = snap.exists ? obrasParaConferir(snap.data(), maximo) : []
  const resumo = { obras: obras.length, gravados: 0, sugeridos: 0 }
  if (!obras.length) return resumo

  const mudancas = []
  // quantas partes cada dublador tem: 1 leitura para a rodada toda, só se alguma obra for gravada (indiceDublador.js)
  let registro = null
  const registroDePartes = () => (registro ||= lerRegistroDePartes(db))
  for (let i = 0; i < obras.length; i += SIMULTANEAS) {
    await Promise.all(obras.slice(i, i + SIMULTANEAS).map(async (entrada) => {
      try {
        const { obra, elenco } = await buscarObraNoTmdb(entrada.chave, chaveTmdb)
        const lista = elencoEmLista(elenco)
        // nada casou (nem com quem já tem voz): só marca a visita, sem abrir a obra
        const previa = planejarPendencias(entrada.itens, lista)
        if (!previa.gravar.length && !previa.sugerir.length) {
          mudancas.push({ chave: entrada.chave, conferidoEm: agora })
          return
        }
        const r = await resolverObra(db, FieldValue, entrada.chave, obra, lista, agora, await registroDePartes())
        resumo.gravados += r.gravados
        resumo.sugeridos += r.sugeridos
        mudancas.push({ chave: entrada.chave, obra, itens: r.itens, conferidoEm: agora })
        if (r.gravados) logger.info(`Pendências: ${r.gravados} ator(es) gravado(s) em ${entrada.chave}`)
      } catch (erro) {
        logger.warn(`Pendências: ${entrada.chave} fica para amanhã (${erro.message})`)
        mudancas.push({ chave: entrada.chave, conferidoEm: agora })
      }
    }))
  }

  // o índice uma vez só, sobre o documento de agora (o admin pode ter mexido enquanto isso)
  await db.runTransaction(async (t) => {
    const atual = await t.get(refIndice)
    t.set(refIndice, aplicarNoIndicePendencias(atual.exists ? atual.data() : null, mudancas, agora))
  })
  return resumo
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const { FieldValue } = require('firebase-admin/firestore')
  const TMDB_KEY = defineSecret('TMDB_KEY')
  const opcoes = { ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 300 }

  exports.pendenciasDiario = onSchedule({ ...opcoes, schedule: '45 5 * * *', timeZone: 'America/Sao_Paulo' }, async () => {
    try {
      const r = await conferirPendencias(db, TMDB_KEY.value(), { FieldValue, logger })
      logger.info(`Pendências: ${r.obras} obra(s) conferida(s), ${r.gravados} gravado(s), ${r.sugeridos} sugestão(ões)`)
    } catch (erro) {
      logger.error(`Pendências falhou (${erro.message})`)
    }
  })

  // admin: conferir agora (Admin → Auditoria → Pendências da importação)
  exports.pendenciasAgora = onCall(opcoes, async (request) => {
    adminRequired(request)
    return conferirPendencias(db, TMDB_KEY.value(), { FieldValue, logger })
  })
}

module.exports = { registrar, conferirPendencias, resolverObra }
