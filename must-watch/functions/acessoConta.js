/*
 * Convites (beta fechado): quem tem um código vira testador.
 *   convites/{codigo} = { limite, usos, usadoPor: { uid: ms }, expiraEm, ativo, nota, criadoEm }
 * O admin cria os códigos pelo app (regras: só admin lê/grava). O resgate é
 * feito aqui porque só o Admin SDK grava a Custom Claim `testador` — e para o
 * código nunca ser validado no navegador.
 * Aqui também o definirPlano (o admin dá e tira o plano). Registrado pelo index.js (registrar).
 */
const { getAuth } = require('firebase-admin/auth')
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { PLANOS_VALIDOS, PLANO_PADRAO } = require('./planos')
const { authRequired } = require('./comum')

let db // o Firestore, que chega pelo registrar

const FORMATO_CONVITE = /^MW-[A-Z0-9]{4}-[A-Z0-9]{4}$/
const TENTATIVAS_CONVITE = { maximo: 8, janelaMs: 60 * 60 * 1000 } // contra força bruta, por conta

async function registrarFalhaConvite(uid) {
  const ref = db.collection('convitesTentativas').doc(uid)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const agora = Date.now()
    const dados = snap.exists ? snap.data() : null
    const dentroDaJanela = dados && agora - Number(dados.desde || 0) < TENTATIVAS_CONVITE.janelaMs
    tx.set(ref, dentroDaJanela ? { desde: dados.desde, falhas: Number(dados.falhas || 0) + 1 } : { desde: agora, falhas: 1 })
  })
}

async function bloqueadoPorTentativas(uid) {
  const snap = await db.collection('convitesTentativas').doc(uid).get()
  if (!snap.exists) return false
  const { desde = 0, falhas = 0 } = snap.data()
  return Date.now() - desde < TENTATIVAS_CONVITE.janelaMs && falhas >= TENTATIVAS_CONVITE.maximo
}

function registrar(exports, { db: banco, REGION_OPTIONS }) {
  db = banco

  exports.resgatarConvite = onCall(REGION_OPTIONS, async (request) => {
    const uid = authRequired(request)
    const token = request.auth.token || {}
    if (token.admin === true || token.testador === true) return { ok: true, jaTinhaAcesso: true }

    if (await bloqueadoPorTentativas(uid)) {
      throw new HttpsError('resource-exhausted', 'Muitas tentativas. Tente de novo em uma hora.')
    }

    const codigo = String(request.data?.codigo || '').toUpperCase().replace(/\s+/g, '').slice(0, 20)
    const falhar = async (mensagem) => {
      await registrarFalhaConvite(uid)
      throw new HttpsError('not-found', mensagem)
    }
    if (!FORMATO_CONVITE.test(codigo)) await falhar('Código inválido. Confira e tente de novo.')

    const ref = db.collection('convites').doc(codigo)
    let motivo = null
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      const c = snap.exists ? snap.data() : null
      if (!c || c.ativo === false) { motivo = 'Código inválido. Confira e tente de novo.'; return }
      if (c.expiraEm && Date.now() > Number(c.expiraEm)) { motivo = 'Este código expirou.'; return }
      if (c.usadoPor?.[uid]) return // mesma conta usando de novo: não gasta outro uso
      if (Number(c.usos || 0) >= Number(c.limite || 1)) { motivo = 'Este código já atingiu o limite de usos.'; return }
      tx.update(ref, { usos: Number(c.usos || 0) + 1, [`usadoPor.${uid}`]: Date.now() })
    })
    if (motivo) await falhar(motivo)

    const auth = getAuth()
    const usuario = await auth.getUser(uid)
    await auth.setCustomUserClaims(uid, { ...(usuario.customClaims || {}), testador: true })
    return { ok: true }
  })

  /*
   * Admin: define o plano de uma conta pelo e-mail.
   *
   * O plano é uma custom claim, então só o Admin SDK escreve — é isso que impede alguém de se
   * promover mexendo no próprio documento. Enquanto não houver cobrança de verdade, é por aqui
   * que se dá e tira Pro/Cinéfilo (para testar, e para os primeiros assinantes na mão). Quando
   * entrar pagamento, o webhook da cobrança chama a mesma função daqui, e mais nada muda.
   *
   * A claim entra no token da pessoa na PRÓXIMA renovação (até uma hora) ou assim que o app
   * pedir o token com força — por isso o app tem o "Atualizar conta".
   */
  exports.definirPlano = onCall(REGION_OPTIONS, async (request) => {
    authRequired(request)
    if (request.auth?.token?.admin !== true) {
      throw new HttpsError('permission-denied', 'Só o admin define planos.')
    }

    const email = String(request.data?.email || '').trim().toLowerCase().slice(0, 200)
    const plano = String(request.data?.plano || '').trim()
    if (!email) throw new HttpsError('invalid-argument', 'Informe o e-mail da conta.')
    if (!PLANOS_VALIDOS.includes(plano)) {
      throw new HttpsError('invalid-argument', `Plano inválido. Use: ${PLANOS_VALIDOS.join(', ')}.`)
    }

    const auth = getAuth()
    let usuario
    try {
      usuario = await auth.getUserByEmail(email)
    } catch {
      throw new HttpsError('not-found', 'Nenhuma conta com esse e-mail.')
    }

    const claims = { ...(usuario.customClaims || {}) }
    // grátis é a ausência de claim: não deixa lixo no token de quem cancelou
    if (plano === PLANO_PADRAO) delete claims.plano
    else claims.plano = plano
    await auth.setCustomUserClaims(usuario.uid, claims)
    return { ok: true, uid: usuario.uid, email, plano }
  })
}

module.exports = { registrar }
