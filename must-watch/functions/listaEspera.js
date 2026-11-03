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
 * renovado, ela entra e vê "Você foi aceito") e por e-mail (avisarAprovacao).
 *
 * E-mails (modelos em emails/modelos.js): vão direto pela API do Resend (enviarEmail), com a chave
 * no segredo RESEND_API_KEY (firebase functions:secrets:set RESEND_API_KEY) e a resposta indo para o
 * contato@. Só saem com EMAIL_ATIVO=true em functions/.env.filmtoday-1276 (sem a linha, desligado),
 * depois de o domínio estar verificado no Resend:
 *   aprovado         ao aprovar → aviso 'enviado' no pedido ('falhou' se o Resend recusar); desligado,
 *                    fica 'pendente' e o admin avisa à mão ("Copiar aviso" / "Já avisei")
 *   pedido recebido  quando chega um pedido com a conta Google (emailPedidoRecebido) — e-mail
 *                    verificado pelo Google, então não vai para endereço digitado errado
 * Testes em tests/lista-espera.test.mjs.
 */
const crypto = require('crypto')
const { slugCanal } = require('./convites')
const modelos = require('./emails/modelos')

/* os e-mails só saem com o domínio verificado no Resend (EMAIL_ATIVO=true no .env das functions) */
const emailLigado = () => process.env.EMAIL_ATIVO === 'true'

// quem assina o envio: qualquer endereço do domínio verificado no Resend serve
const REMETENTE = 'Matheus do Must Watch <ola@mustwatch.com.br>'
const API_RESEND = 'https://api.resend.com/emails'

/* um modelo → o corpo do envio na API do Resend (a tag `tipo` separa os e-mails no painel dele) */
const corpoDoEmail = ({ para, modelo, tipo }) => ({
  from: REMETENTE,
  to: [para],
  reply_to: modelos.CONTATO,
  subject: modelo.assunto,
  html: modelo.html,
  text: modelo.texto,
  tags: [{ name: 'tipo', value: tipo }],
})

/* manda um e-mail → o id do Resend; lança com o motivo se ele recusar (sem biblioteca: o fetch do Node) */
async function enviarEmail({ para, modelo, tipo, chave, buscar = fetch }) {
  const resposta = await buscar(API_RESEND, {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpoDoEmail({ para, modelo, tipo })),
  })
  if (!resposta.ok) {
    const motivo = await resposta.text().catch(() => '')
    throw new Error(`Resend ${resposta.status}: ${motivo}`.slice(0, 300))
  }
  return (await resposta.json().catch(() => ({})))?.id || null
}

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
 * E-mail desligado (ou sem chave, ou sem e-mail no pedido): 'pendente', e o admin avisa à mão.
 * Ligado: vai na hora e o pedido sai da lista de quem falta avisar; se o Resend recusar, 'falhou'
 * (o admin vê o selo e avisa à mão).
 */
async function avisarAprovacao(pedido = {}, uid = null, { chave, buscar } = {}) {
  if (!emailLigado() || !chave || !pedido.email) return 'pendente'
  try {
    const modelo = modelos.aprovado({ nome: pedido.nome, email: pedido.email })
    await enviarEmail({ para: pedido.email, modelo, tipo: 'aprovado', chave, buscar })
    return 'enviado'
  } catch (erro) {
    console.warn('[aprovarPedidoConvite] e-mail não foi:', uid, erro?.message || erro)
    return 'falhou'
  }
}

const temGoogle = (usuario) => (usuario?.providerData || []).some((p) => p.providerId === 'google.com')

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { onDocumentCreated } = require('firebase-functions/v2/firestore')
  const { defineSecret } = require('firebase-functions/params')
  const { getAuth } = require('firebase-admin/auth')
  // a chave do Resend: só estas duas funções a recebem
  const RESEND_API_KEY = defineSecret('RESEND_API_KEY')

  exports.aprovarPedidoConvite = onCall({ ...REGION_OPTIONS, secrets: [RESEND_API_KEY] }, async (request) => {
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
    const aviso = await avisarAprovacao(pedido, uid, { chave: RESEND_API_KEY.value() })
    const lote = db.batch()
    lote.set(db.collection('convites').doc(codigo), dados.convite)
    lote.update(ref, { ...dados.pedido, aviso })
    await lote.commit()
    return { ok: true, codigo, aviso }
  })

  /* chegou um pedido com a conta Google: o "você está na lista" (só com o e-mail ligado) */
  exports.emailPedidoRecebido = onDocumentCreated(
    { document: 'pedidosConvite/{uid}', region: REGION_OPTIONS.region, secrets: [RESEND_API_KEY] },
    async (evento) => {
      if (!emailLigado()) return
      const pedido = evento.data?.data() || {}
      if (pedido.google !== true || !pedido.email) return
      const modelo = modelos.pedidoRecebido({ nome: pedido.nome, email: pedido.email })
      try {
        await enviarEmail({ para: pedido.email, modelo, tipo: 'pedido-recebido', chave: RESEND_API_KEY.value() })
      } catch (erro) {
        // não repete: o pedido está gravado e o admin aprova do mesmo jeito
        console.warn('[emailPedidoRecebido] e-mail não foi:', evento.params.uid, erro?.message || erro)
      }
    },
  )
}

module.exports = { registrar, dadosDaAprovacao, avisarAprovacao, gerarCodigo, canalDoPedido, corpoDoEmail, enviarEmail, REMETENTE }
