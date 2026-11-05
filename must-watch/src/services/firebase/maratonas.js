/*
 * Firebase — planos de maratona (maratonas/{uid}_{serieId}; as regras puras: utils/maratona.js).
 *   { uid, serieId, serieChave, nome, poster, alvo, rotulo, episodios: [{ t, e, nome, min }],
 *     ate: 'AAAA-MM-DD', hora, criadoEm, ultimoAviso }
 * Regras (firestore.rules): cada um lê, grava e apaga só os seus. Quem avisa é functions/maratona.js.
 * Custos: os seus planos, 1 consulta por sessão (uma leitura por plano); salvar/apagar, 1 gravação.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'

const idDoPlano = (uid, serieId) => `${uid}_${Number(serieId)}`

export async function lerMinhasMaratonasFirebase(uid) {
  if (!firebaseConfigurado || !uid) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, query, where } = ctx.firestore
  const snap = await getDocs(query(collection(ctx.db, 'maratonas'), where('uid', '==', uid)))
  return snap.docs.map((d) => d.data())
}

export async function salvarMaratonaFirebase(uid, plano) {
  if (!firebaseConfigurado || !uid) throw new Error('Entre na sua conta para fazer um plano.')
  const ctx = await obterContextoFirestore()
  const { doc, setDoc } = ctx.firestore
  const registro = { ...plano, uid, serieId: Number(plano.serieId), ultimoAviso: '' }
  await setDoc(doc(ctx.db, 'maratonas', idDoPlano(uid, plano.serieId)), registro)
  return registro
}

export async function apagarMaratonaFirebase(uid, serieId) {
  if (!firebaseConfigurado || !uid) return
  const ctx = await obterContextoFirestore()
  const { deleteDoc, doc } = ctx.firestore
  await deleteDoc(doc(ctx.db, 'maratonas', idDoPlano(uid, serieId)))
}
