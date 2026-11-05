/*
 * Firebase — "Vamos ver juntos?" (juntos/{id}; o formato e as regras puras: utils/juntos.js).
 * Regras (firestore.rules): quem tem acesso ao beta cria o seu; qualquer um com o link lê (o id
 * é sorteado, ninguém adivinha); qualquer visitante (a conta anônima que o app cria na hora) grava
 * a resposta UMA vez, antes de vencer; o dono apaga.
 * Custos: criar 1 gravação; abrir o link 1 leitura; responder 1 gravação.
 */
import { firebaseConfigurado, garantirUsuarioFirebase, obterContextoFirestore } from './base.js'
import { limparResposta, primeiroNome, VALIDADE } from '@/utils/juntos'

const lerJuntos = (id, d = {}) => ({
  id,
  dono: String(d.dono || ''),
  nomeDono: String(d.nomeDono || ''),
  criadoEm: Number(d.criadoEm || 0),
  expiraEm: Number(d.expiraEm || 0),
  streamingsDono: Array.isArray(d.streamingsDono) ? d.streamingsDono.map(Number) : [],
  opcoes: Array.isArray(d.opcoes) ? d.opcoes : [],
  resposta: d.resposta && typeof d.resposta === 'object' ? d.resposta : null,
})

/* { nomeDono, streamingsDono, opcoes } → o id do link. Lança com a mensagem para a tela. */
export async function criarJuntosFirebase({ nomeDono, streamingsDono = [], opcoes = [] }, agora = Date.now()) {
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor agora.')
  if (!opcoes.length) throw new Error('Guarde alguns títulos no Quero ver primeiro.')
  await garantirUsuarioFirebase()
  const ctx = await obterContextoFirestore()
  const uid = ctx?.auth?.currentUser?.uid
  if (!uid) throw new Error('Entre na sua conta para chamar alguém.')
  const { collection, doc, setDoc } = ctx.firestore
  const ref = doc(collection(ctx.db, 'juntos'))
  await setDoc(ref, {
    dono: uid,
    nomeDono: primeiroNome(nomeDono),
    criadoEm: agora,
    expiraEm: agora + VALIDADE,
    streamingsDono: streamingsDono.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30),
    opcoes,
    resposta: null,
  })
  return ref.id
}

/* o convite pelo id do link, ou null (não existe, ou sem conexão) */
export async function lerJuntosFirebase(id) {
  if (!firebaseConfigurado || !id) return null
  const ctx = await obterContextoFirestore()
  if (!ctx) return null
  const { doc, getDoc } = ctx.firestore
  const snap = await getDoc(doc(ctx.db, 'juntos', String(id)))
  return snap.exists() ? lerJuntos(snap.id, snap.data()) : null
}

/* a resposta de quem recebeu o link (cria a conta anônima na hora, se precisar) → o convite com ela */
export async function responderJuntosFirebase(juntos, resposta, agora = Date.now()) {
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor agora.')
  await garantirUsuarioFirebase()
  const ctx = await obterContextoFirestore()
  if (!ctx?.auth?.currentUser) throw new Error('Sem conexão com o servidor agora.')
  const limpa = limparResposta(resposta, juntos.opcoes, agora)
  const { doc, updateDoc } = ctx.firestore
  await updateDoc(doc(ctx.db, 'juntos', juntos.id), { resposta: limpa })
  return { ...juntos, resposta: limpa }
}
