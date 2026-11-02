/*
 * Lista de espera → Aprovar (Admin → Divulgação → Lista de espera; função aprovarPedidoConvite).
 *
 * O pedido feito com a conta Google (pedidosConvite/{uid}, google: true) é aprovado direto na conta,
 * sem código:
 *   1. a claim `testador`, a mesma que o resgate de um código dá (acesso.js, regras temAcesso())
 *   2. um convite só de registro, já usado por ela (convites/{codigo}, usadoPor: { uid }): assim quem
 *      entrou pela lista conta no Admin → Testadores e no resumo por canal como quem entrou por código
 *   3. o pedido vira 'aprovado', com o código de registro e o `aviso`
 * A pessoa fica sabendo ao abrir o app logada (src/composables/useMeuPedidoConvite.js: o token é
 * renovado, ela entra e vê "Você foi aceito"). Fora do app, o aviso é avisarAprovacao: hoje não
 * manda nada e só marca 'pendente' — quando houver e-mail, é só ele mudar, e os 'pendente' antigos
 * dizem a quem ainda falta avisar.
 * Testes em tests/lista-espera.test.mjs.
 */
const crypto = require('crypto')
const { slugCanal } = require('./convites')

// o mesmo alfabeto dos códigos do app (src/services/firebase/convites.js): sem 0/O, 1/I/L
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function gerarCodigo() {
  const letras = [...crypto.randomBytes(8)].map((b) => ALFABETO[b % ALFABETO.length]).join('')
  return `MW-${letras.slice(0, 4)}-${letras.slice(4)}`
}

/* o canal que conta: a origem do link vale mais que o marcado (igual a src/utils/listaEspera.js) */
const canalDoPedido = (p = {}) => slugCanal(p.origem) || slugCanal(p.canal) || 'outro'

/* o que a aprovação grava → { convite, pedido } */
function dadosDaAprovacao(pedido = {}, uid, codigo, agora = Date.now()) {
  return {
    convite: {
      limite: 1,
      usos: 1,
      usadoPor: { [uid]: agora },
      expiraEm: null,
      ativo: false, // só de registro: ninguém mais usa
      nota: `Lista: ${pedido.nome || ''} <${pedido.email || ''}>`.slice(0, 120),
      canal: canalDoPedido(pedido),
      origem: 'lista',
      criadoEm: agora,
    },
    pedido: { status: 'aprovado', codigo, aprovadoEm: agora, atualizadoEm: agora },
  }
}

/*
 * O aviso de "você foi aceito" fora do app → 'pendente' | 'enviado' | 'falhou'.
 * Hoje não há e-mail: a pessoa vê o aviso ao abrir o app, e o admin tem a mensagem pronta para
 * mandar à mão. Quando houver (extensão Trigger Email, ou um serviço como Resend), é aqui.
 */
async function avisarAprovacao(/* pedido, uid */) {
  return 'pendente'
}

const temGoogle = (usuario) => (usuario?.providerData || []).some((p) => p.providerId === 'google.com')

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { getAuth } = require('firebase-admin/auth')

  exports.aprovarPedidoConvite = onCall(REGION_OPTIONS, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin aprova pedidos.')
    const uid = String(request.data?.uid || '').trim()
    if (!uid || uid.length > 128) throw new HttpsError('invalid-argument', 'Pedido inválido.')

    const ref = db.collection('pedidosConvite').doc(uid)
    const snap = await ref.get()
    if (!snap.exists) throw new HttpsError('not-found', 'Pedido não encontrado.')
    const pedido = snap.data()
    if (pedido.status === 'aprovado') return { ok: true, jaAprovado: true, codigo: pedido.codigo || null }

    const auth = getAuth()
    const usuario = await auth.getUser(uid).catch(() => null)
    if (!usuario) throw new HttpsError('failed-precondition', 'A conta deste pedido não existe mais.')
    if (!temGoogle(usuario)) throw new HttpsError('failed-precondition', 'Este pedido não tem conta Google: use "Convidar" (código).')

    const agora = Date.now()
    const codigo = gerarCodigo()
    const dados = dadosDaAprovacao(pedido, uid, codigo, agora)
    // o acesso primeiro: se o resto falhar, a pessoa já entra (e aprovar de novo completa o registro)
    await auth.setCustomUserClaims(uid, { ...(usuario.customClaims || {}), testador: true })
    const aviso = await avisarAprovacao(pedido, uid)
    const lote = db.batch()
    lote.set(db.collection('convites').doc(codigo), dados.convite)
    lote.update(ref, { ...dados.pedido, aviso })
    await lote.commit()
    return { ok: true, codigo }
  })
}

module.exports = { registrar, dadosDaAprovacao, avisarAprovacao, gerarCodigo, canalDoPedido }
