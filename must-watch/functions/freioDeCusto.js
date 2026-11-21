/*
 * Freio de custo: a chave de emergência contra uma conta que dispara (2026-11: robôs abriram o site
 * dezenas de milhares de vezes num dia e o mês saltou de R$ 0 para ~R$ 145).
 *
 * Como liga:
 *   - sozinho: o orçamento do Google Cloud (Faturamento → Orçamentos) publica o gasto do mês no
 *     tópico Pub/Sub "orcamento" várias vezes por dia; uma assinatura push entrega em
 *     freioDeCustoAviso, que confere e, se o gasto passou do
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
 * Dois limites (os dois em R$, o que vier primeiro liga):
 *   limite     o total do mês (desliga sozinho no mês seguinte)
 *   limiteDia  quanto o total subiu num só dia — pega a noite que dispara mesmo com o mês já alto
 *              (desliga sozinho no dia seguinte)
 * Ao ligar sozinho, avisa o admin no celular (functions/avisosAdmin.js, tipo "custo").
 *
 * admin/freio: { ativo, automatico, porDia, desde, motivo, limite, limiteDia, dia: { data, inicio },
 *               ultimo: { custo, orcamento, moeda, inicio, em }, chave }
 * O app lê (firestore.rules: só o admin); só o servidor grava.
 */
const LIMITE_PADRAO = 30 // R$ no mês, até o admin escolher outro
const LIMITE_DIA_PADRAO = 10 // R$ num só dia: o gasto do mês subir isso desde o primeiro aviso do dia liga o freio

/* o dia de hoje em Brasília ("2026-11-21") */
const diaDeHoje = (agora = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(agora))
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
  const limiteDia = Number(estado.limiteDia) > 0 ? Number(estado.limiteDia) : LIMITE_DIA_PADRAO
  const ultimo = { ...aviso, em: agora }
  const mesNovo = estado.ultimo?.inicio && aviso.inicio && estado.ultimo.inicio !== aviso.inicio
  // o gasto do dia: quanto o total do mês subiu desde o primeiro aviso de hoje (no mês novo, recomeça)
  const hoje = diaDeHoje(agora)
  const diaNovo = estado.dia?.data !== hoje || mesNovo
  const dia = diaNovo ? { data: hoje, inicio: mesNovo ? 0 : (estado.ultimo?.custo ?? aviso.custo) } : estado.dia
  const gastoDoDia = Math.max(0, aviso.custo - dia.inicio)
  const base = { ...estado, limite, limiteDia, ultimo, dia }

  // ligado sozinho: desliga no mês novo (pelo limite do mês) ou no dia seguinte (pelo limite do dia)
  if (estado.ativo && estado.automatico) {
    const acabou = estado.porDia ? diaNovo && aviso.custo < limite : mesNovo && aviso.custo < limite
    if (acabou) return { ...base, ativo: false, automatico: false, porDia: false, desde: null, motivo: `${estado.porDia ? 'Dia' : 'Mês'} novo: o freio automático desligou.` }
    return base
  }
  if (estado.ativo) return base // ligado à mão: só a mão desliga
  if (aviso.custo >= limite) {
    return { ...base, ativo: true, automatico: true, porDia: false, desde: agora, motivo: `O gasto do mês chegou a ${valor(aviso.custo, aviso.moeda)} (limite: ${valor(limite, aviso.moeda)}).` }
  }
  if (gastoDoDia >= limiteDia) {
    return { ...base, ativo: true, automatico: true, porDia: true, desde: agora, motivo: `Hoje o gasto subiu ${valor(gastoDoDia, aviso.moeda)} (limite do dia: ${valor(limiteDia, aviso.moeda)}).` }
  }
  return base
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
  const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')
  const { getFirestore } = require('firebase-admin/firestore')
  const { adminRequired } = require('./comum')
  const { avisarAdmins } = require('./avisosAdmin')
  const ref = () => getFirestore().doc(CAMINHO.join('/'))

  /*
   * O aviso do orçamento chega por uma assinatura PUSH do tópico "orcamento" (criada à mão no
   * console: Pub/Sub → orcamento → Criar assinatura → Push → o endereço que o Admin mostra).
   * Não é um gatilho onMessagePublished porque a publicação precisaria criar o tópico, e a conta
   * do CI não consegue (403 em pubsub.topics.create mesmo com o papel de Editor do Pub/Sub).
   * A chave no endereço (?chave=, gerada no Admin, em admin/freio) impede que qualquer um mande aviso falso.
   */
  exports.freioDeCustoAviso = onRequest({ ...REGION_OPTIONS, memory: '256MiB', timeoutSeconds: 30, maxInstances: 1 }, async (req, res) => {
    if (req.method !== 'POST') return res.status(405).send('')
    const aviso = lerAvisoDoOrcamento(req.body?.message?.data)
    let ligouAgora = ''
    try {
      await getFirestore().runTransaction(async (t) => {
        const doc = await t.get(ref())
        const antes = doc.exists ? doc.data() : {}
        if (!antes.chave || String(req.query.chave || '') !== antes.chave) throw Object.assign(new Error('chave'), { status: 403 })
        if (!aviso) return
        const depois = decidir(antes, aviso)
        if (depois.ativo !== Boolean(antes.ativo)) logger.warn(`Freio de custo ${depois.ativo ? 'LIGADO' : 'desligado'}: ${depois.motivo}`)
        if (depois.ativo && !antes.ativo) ligouAgora = depois.motivo
        t.set(ref(), depois)
      })
      // ligou: avisa o admin no celular (Admin → Integrações → Avisos para o admin → "Custo")
      if (ligouAgora) {
        await avisarAdmins(getFirestore(), 'custo', {
          titulo: 'Freio de custo ligado', corpo: ligouAgora, link: '/admin/analise', tag: 'freio-de-custo',
        }).catch((e) => logger.warn(`Aviso do freio falhou: ${e.message}`))
      }
    } catch (e) {
      // chave errada: 403 (o Pub/Sub tenta de novo, mas é aviso falso); falha nossa: 500 (ele tenta de novo)
      return res.status(e.status || 500).send('')
    }
    return res.status(204).send('') // recebido: o Pub/Sub não manda de novo
  })

  exports.freioDeCustoAdmin = onCall({ ...REGION_OPTIONS, memory: '256MiB', timeoutSeconds: 30 }, async (request) => {
    adminRequired(request, 'Só o admin mexe no freio de custo.')
    const { acao, limite } = request.data || {}
    const agora = Date.now()
    if (acao === 'ligar') {
      await ref().set({ ativo: true, automatico: false, desde: agora, motivo: 'Ligado à mão no Admin.' }, { merge: true })
    } else if (acao === 'desligar') {
      await ref().set({ ativo: false, automatico: false, desde: null, motivo: 'Desligado à mão no Admin.' }, { merge: true })
    } else if (acao === 'endereco') {
      // a chave do endereço do aviso (uma vez; depois devolve a mesma)
      const doc = await ref().get()
      let chave = doc.exists ? doc.data()?.chave : null
      if (!chave) {
        chave = require('node:crypto').randomBytes(18).toString('base64url')
        await ref().set({ chave }, { merge: true })
      }
      return { ok: true, chave }
    } else if (acao === 'limite') {
      const n = Number(limite)
      if (!(n >= 1 && n <= 100_000)) throw new HttpsError('invalid-argument', 'O limite vai de R$ 1 a R$ 100.000.')
      const campo = request.data?.porDia ? 'limiteDia' : 'limite'
      await ref().set({ [campo]: Math.round(n) }, { merge: true })
    } else {
      throw new HttpsError('invalid-argument', 'Ação desconhecida.')
    }
    return { ok: true }
  })
}

module.exports = { registrar, lerAvisoDoOrcamento, decidir, criarLeitorDoFreio, LIMITE_PADRAO, LIMITE_DIA_PADRAO }
