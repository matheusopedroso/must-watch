/*
 * Pergunta de satisfação (utils/satisfacao.js): uma resposta por conta em satisfacao/{uid}
 * (responder de novo substitui). Só o admin lê todas (Painel → Uso → Satisfação).
 */
import { firebaseConfigurado, obterContextoFirestore, obterUsuarioFirebase } from './base.js'

export async function enviarSatisfacaoFirebase(resposta) {
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor.')
  const [contexto, usuario] = await Promise.all([obterContextoFirestore(), obterUsuarioFirebase()])
  if (!contexto || !usuario?.uid) throw new Error('Entre no app para responder.')
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'satisfacao', usuario.uid), { ...resposta, uid: usuario.uid, em: Date.now() })
}

/* admin: todas as respostas (o beta é pequeno; uma leitura por resposta) */
export async function listarSatisfacaoFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'satisfacao'))
  return snap.docs.map((d) => d.data())
}
