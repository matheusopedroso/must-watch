/*
 * "Vamos ver juntos?" (src/utils/juntos.js): quando a pessoa que recebeu o link responde, avisa
 * quem mandou, no celular: "Ana respondeu: vocês combinam em 4 títulos". Uma leitura (os
 * aparelhos do dono) e um envio por resposta; o aviso e os aparelhos são os de notificacoes.js.
 */
const { aparelhosDoUsuario, enviar, soOsTokens } = require('./notificacoes')

const REGIAO_BANCO = 'southamerica-east1'

/* a mensagem: quem respondeu e quantos títulos os dois querem */
function mensagemDaResposta(antes, depois) {
  if (antes?.resposta || !depois?.resposta) return null
  const nome = String(depois.resposta.nome || '').trim() || 'Quem você chamou'
  const n = Array.isArray(depois.resposta.topa) ? depois.resposta.topa.length : 0
  return {
    titulo: `${nome} respondeu`,
    corpo: n
      ? `Vocês combinam em ${n} ${n === 1 ? 'título' : 'títulos'} do seu Quero ver. Veja onde dá para assistir.`
      : 'Nada do seu Quero ver dessa vez. Que tal chamar com outros títulos?',
  }
}

function registrar(exports) {
  const { onDocumentUpdated } = require('firebase-functions/v2/firestore')
  const { getFirestore } = require('firebase-admin/firestore')
  const { getMessaging } = require('firebase-admin/messaging')
  exports.juntosRespondido = onDocumentUpdated({ document: 'juntos/{id}', region: REGIAO_BANCO }, async (evento) => {
    const antes = evento.data?.before?.data()
    const depois = evento.data?.after?.data()
    const mensagem = mensagemDaResposta(antes, depois)
    if (!mensagem || !depois.dono) return
    const db = getFirestore()
    const tokens = soOsTokens(await aparelhosDoUsuario(db, depois.dono))
    await enviar(db, getMessaging(), tokens, { ...mensagem, link: `/juntos/${evento.params.id}`, tag: `juntos-${evento.params.id}` }, console)
  })
}

module.exports = { registrar, mensagemDaResposta }
