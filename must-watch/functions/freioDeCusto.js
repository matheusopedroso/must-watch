/*
 * Freio de custo: a chave de emergência contra uma conta que dispara (2026-11: robôs abriram o site
 * dezenas de milhares de vezes num dia e o mês saltou de R$ 0 para ~R$ 145).
 *
 * Como liga:
 *   - sozinho: o orçamento do Google Cloud (Faturamento → Orçamentos) publica o gasto do mês no
 *     tópico Pub/Sub "orcamento" várias vezes por dia; freioDeCusto confere e, se o gasto passou do
 *     limite (admin/freio → limite, em R$), liga a chave. No mês seguinte ele desliga sozinho
 *     (só se foi ele que ligou).
 *   - à mão: Admin → Análise → "Freio de custo" (freioDeCustoAdmin).
 *
 * O que a chave faz (functions/previaLink.js e tunelErros.js leem admin/freio, guardado 5 min):
 *   - robô leva 429 sempre (não baixa página nem roda o app);
 *   - as páginas saem sem a prévia (sem leitura do banco nem do TMDB): o app funciona igual;
 *   - o túnel do Sentry não repassa nada.
 * Não desliga o faturamento: login, rotinas e notificações seguem (desligar o faturamento quebraria o app).
 *
 * admin/freio: { ativo, automatico, desde, motivo, limite, ultimo: { custo, orcamento, moeda, inicio, em } }
 * O app lê (firestore.rules: só o admin); só o servidor grava.
 */
const LIMITE_PADRAO = 30 // R$ no mês, até o admin escolher outro
const CAMINHO = ['admin', 'freio']

/* "R$ 145,77" (BRL vira R$) */
const valor = (n, moeda = 'BRL') => `${moeda === 'BRL' ? 'R$' : moeda} ${Number(n).toFixed(2).replace('.', ',')}`

/* a mensagem do orçamento (JSON em base64) → { custo, orcamento, moeda, inicio } ou null */
function lerAvisoDoOrcamento(dados) {
  try {
    const texto = typeof dados === 'string' ? Buffer.from(dados, 'base64').toString('utf8') : JSON.stringify(dados || {})
    const a = JSON.parse(texto)
    const custo = Number(a.costAmount)
    if (!Number.isFinite(custo)) return null
    return {
      custo,
      orcamento: Number(a.budgetAmount) || null,
      moeda: a.currencyCode || 'BRL',
      inicio: a.costIntervalStart || null, // o começo do mês da conta: muda no mês seguinte
    }
  } catch {
    return null
  }
}

/*
 * O que fazer com um aviso, dado o estado salvo → o novo estado (ou null: nada muda além do "último")
 *   passou do limite e estava desligado → liga (automático)
 *   mês novo e foi o automático que ligou → desliga
 */
function decidir(estado = {}, aviso, agora = Date.now()) {
  const limite = Number(estado.limite) > 0 ? Number(estado.limite) : LIMITE_PADRAO
  const ultimo = { ...aviso, em: agora }
  const mesNovo = estado.ultimo?.inicio && aviso.inicio && estado.ultimo.inicio !== aviso.inicio
  if (estado.ativo && estado.automatico && mesNovo && aviso.custo < limite) {
    return { ...estado, ativo: false, automatico: false, desde: null, motivo: 'Mês novo: o freio automático desligou.', ultimo }
  }
  if (!estado.ativo && aviso.custo >= limite) {
    return {
      ...estado, limite, ativo: true, automatico: true, desde: agora, ultimo,
      motivo: `O gasto do mês chegou a ${valor(aviso.custo, aviso.moeda)} (limite: ${valor(limite, aviso.moeda)}).`,
    }
  }
  return { ...estado, limite, ultimo }
}

/* a chave, lida no máximo a cada 5 min por instância (1 leitura), para as funções que obedecem */
function criarLeitorDoFreio(db, { validade = 5 * 60_000 } = {}) {
  let guardado = { ativo: false, em: 0 }
  return async function freioLigado() {
    if (Date.now() - guardado.em < validade) return guardado.ativo
    try {
      const doc = await db.doc(CAMINHO.join('/')).get()
      guardado = { ativo: doc.exists && doc.data()?.ativo === true, em: Date.now() }
    } catch {
      guardado = { ...guardado, em: Date.now() } // sem ler: fica como estava (e tenta de novo depois)
    }
    return guardado.ativo
  }
}

function registrar(exports, { REGION_OPTIONS }) {
  const { onMessagePublished } = require('firebase-functions/v2/pubsub')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')
  const { getFirestore } = require('firebase-admin/firestore')
  const { adminRequired } = require('./comum')
  const ref = () => getFirestore().doc(CAMINHO.join('/'))

  // false: o freio fica só à mão (se o gatilho do Pub/Sub não subir, a publicação inteira falha)
  const GATILHO_DO_ORCAMENTO = true // github-deploy@ é Editor do Pub/Sub (2026-11-21); false se a publicação voltar a falhar no tópico
  if (GATILHO_DO_ORCAMENTO) exports.freioDeCusto = onMessagePublished({ ...REGION_OPTIONS, topic: 'orcamento', memory: '256MiB', timeoutSeconds: 30 }, async (evento) => {
    const aviso = lerAvisoDoOrcamento(evento.data?.message?.data)
    if (!aviso) return
    await getFirestore().runTransaction(async (t) => {
      const doc = await t.get(ref())
      const antes = doc.exists ? doc.data() : {}
      const depois = decidir(antes, aviso)
      if (depois.ativo !== Boolean(antes.ativo)) logger.warn(`Freio de custo ${depois.ativo ? 'LIGADO' : 'desligado'}: ${depois.motivo}`)
      t.set(ref(), depois)
    })
  })

  exports.freioDeCustoAdmin = onCall({ ...REGION_OPTIONS, memory: '256MiB', timeoutSeconds: 30 }, async (request) => {
    adminRequired(request, 'Só o admin mexe no freio de custo.')
    const { acao, limite } = request.data || {}
    const agora = Date.now()
    if (acao === 'ligar') {
      await ref().set({ ativo: true, automatico: false, desde: agora, motivo: 'Ligado à mão no Admin.' }, { merge: true })
    } else if (acao === 'desligar') {
      await ref().set({ ativo: false, automatico: false, desde: null, motivo: 'Desligado à mão no Admin.' }, { merge: true })
    } else if (acao === 'limite') {
      const n = Number(limite)
      if (!(n >= 1 && n <= 100_000)) throw new HttpsError('invalid-argument', 'O limite vai de R$ 1 a R$ 100.000.')
      await ref().set({ limite: Math.round(n) }, { merge: true })
    } else {
      throw new HttpsError('invalid-argument', 'Ação desconhecida.')
    }
    return { ok: true }
  })
}

module.exports = { registrar, lerAvisoDoOrcamento, decidir, criarLeitorDoFreio, LIMITE_PADRAO }
