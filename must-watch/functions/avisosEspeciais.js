/*
 * "Me avise quando abrir": quem abriu o link de um especial agendado antes da hora e pediu o aviso
 * (src/components/especial/EmBreveEspecial.vue) tem o endereço em avisosPush/{uid}.especiais. A
 * cada 15 min, esta rotina vê os especiais que entraram no ar nas últimas 6 h e avisa no celular
 * quem pediu — uma vez só (o que já foi avisado fica em indices/avisosEspeciais). Depois de avisar,
 * o endereço sai de avisosPush/{uid}.especiais (a lista de cada um não cresce à toa).
 *
 * Custo por rodada: 1 consulta (os especiais com publicarEm nas últimas 6 h; quase sempre não vem
 * nenhum: 1 leitura). Com um que abriu: + o registro do que já foi avisado, a consulta de quem
 * pediu, os aparelhos de cada um e 1 gravação por pedido (tirar o endereço), uma vez só. Os aparelhos e o envio são os dos outros avisos (notificacoes.js).
 *
 * Para o admin (Admin → Especiais): quantos pediram o aviso de cada especial agendado — uma
 * contagem por endereço (count(), 1 leitura a cada 1000 pedidos), sem ler os pedidos em si.
 */
const { aparelhosDoUsuario, enviar, soOsTokens } = require('./notificacoes')

const JANELA_MS = 6 * 3_600_000 // cobre rodadas que falharem (e o atraso do agendador)
const VALIDADE_ENVIADOS_MS = 30 * 86_400_000
const DOC_ENVIADOS = 'avisosEspeciais'
const MAX_TOKENS_POR_ENVIO = 500 // o limite do sendEachForMulticast
const MAX_POR_LOTE = 500 // o limite de gravações de um lote do Firestore

/* avisado: o endereço sai do pedido de cada um (em lotes de até 500 gravações) */
async function tirarDosPedidos(db, docs, slug, remover) {
  for (let i = 0; i < docs.length; i += MAX_POR_LOTE) {
    const lote = db.batch()
    for (const d of docs.slice(i, i + MAX_POR_LOTE)) lote.update(d.ref, { especiais: remover(slug) })
    await lote.commit()
  }
}

/* os especiais que acabaram de abrir e ainda não foram avisados (por endereço e hora) */
function abertosParaAvisar(especiais = [], enviados = {}, agora = Date.now()) {
  return especiais.filter((e) => e?.slug
    && e.publicada === true
    && Number.isInteger(e.publicarEm)
    && e.publicarEm <= agora
    && e.publicarEm > agora - JANELA_MS
    && enviados[e.slug] !== e.publicarEm)
}

function mensagemDoEspecial(e) {
  return {
    titulo: `Já está no ar: ${e.titulo}`,
    corpo: e.subtitulo || 'O especial que você pediu para avisar abriu. Toque para ver.',
    link: `/especial/${e.slug}`,
    tag: `especial-${e.slug}`,
  }
}

/* o registro do que já foi avisado, sem o que passou de 30 dias */
const limparEnviados = (enviados, agora) => Object.fromEntries(Object.entries(enviados || {}).filter(([, v]) => Number(v) > agora - VALIDADE_ENVIADOS_MS))

async function executarAvisosEspeciais(db, messaging, logger, agora = Date.now(), remover = (v) => require('firebase-admin/firestore').FieldValue.arrayRemove(v)) {
  const snap = await db.collection('especiais').where('publicarEm', '>', agora - JANELA_MS).get()
  if (snap.empty) return { especiais: 0, enviados: 0 }
  const refEnviados = db.collection('indices').doc(DOC_ENVIADOS)
  const enviados = (await refEnviados.get()).data() || {}
  const abertos = abertosParaAvisar(snap.docs.map((d) => d.data()), enviados, agora)
  if (!abertos.length) return { especiais: 0, enviados: 0 }

  let total = 0
  for (const e of abertos) {
    const pedidos = await db.collection('avisosPush').where('especiais', 'array-contains', e.slug).get()
    const tokens = []
    for (const d of pedidos.docs) {
      if (d.data()?.ativo === false) continue
      tokens.push(...soOsTokens(await aparelhosDoUsuario(db, d.id)))
    }
    for (let i = 0; i < tokens.length; i += MAX_TOKENS_POR_ENVIO) {
      total += (await enviar(db, messaging, tokens.slice(i, i + MAX_TOKENS_POR_ENVIO), mensagemDoEspecial(e), logger)).enviados
    }
    enviados[e.slug] = e.publicarEm
    await tirarDosPedidos(db, pedidos.docs, e.slug, remover).catch((erro) => logger?.warn?.(`Avisos de especial: não deu para limpar os pedidos de ${e.slug} (${erro.message})`))
    logger?.info?.(`Avisos de especial: ${e.slug} — ${pedidos.size} pedido(s), ${tokens.length} aparelho(s)`)
  }
  await refEnviados.set(limparEnviados(enviados, agora))
  return { especiais: abertos.length, enviados: total }
}

/* quantos pediram o aviso de cada especial → { [slug]: número } (até 20 endereços por vez) */
async function contarPedidos(db, slugs = []) {
  const lista = [...new Set((Array.isArray(slugs) ? slugs : []).map(String).filter((s) => s.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)))].slice(0, 20)
  const contagens = await Promise.all(lista.map(async (slug) => {
    const snap = await db.collection('avisosPush').where('especiais', 'array-contains', slug).count().get()
    return [slug, Number(snap.data().count) || 0]
  }))
  return Object.fromEntries(contagens)
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  const { getMessaging } = require('firebase-admin/messaging')
  const { logger } = require('firebase-functions')

  exports.avisosEspeciais = onSchedule(
    { ...REGION_OPTIONS, schedule: 'every 15 minutes', timeZone: 'America/Sao_Paulo', timeoutSeconds: 300 },
    async () => {
      try {
        const r = await executarAvisosEspeciais(db, getMessaging(), logger)
        if (r.especiais) logger.info(`Avisos de especial: ${r.especiais} especial(is), ${r.enviados} aparelho(s)`)
      } catch (erro) {
        logger.error(`Avisos de especial: rotina falhou (${erro.message})`)
      }
    },
  )

  // admin: a lista dos especiais mostra quantos pediram o aviso dos agendados
  exports.avisosEspeciaisPedidos = onCall(REGION_OPTIONS, async (request) => {
    adminRequired(request, 'Só o admin vê os pedidos de aviso.')
    return { pedidos: await contarPedidos(db, request.data?.slugs) }
  })
}

module.exports = { abertosParaAvisar, mensagemDoEspecial, limparEnviados, executarAvisosEspeciais, contarPedidos, registrar }
