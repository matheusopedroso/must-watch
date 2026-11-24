/*
 * Um índice aberto (indices/{id} da lista pública das regras): primeiro pela borda (services/borda.js,
 * a cópia de 1 hora no Cloudflare), e só se ela não responder, 1 leitura do Firestore — como antes.
 * Quem lê índice aberto passa por aqui: indices.js, pessoas.js (Busca e desativadas), legendas.js, tema.js.
 *   → os dados do documento, ou null se ainda não existe
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { lerIndicePelaBorda } from '@/services/borda'

export async function lerIndiceAberto(id) {
  if (!firebaseConfigurado) return null
  const daBorda = await lerIndicePelaBorda(id)
  if (daBorda) return daBorda.existe ? daBorda.dados : null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', id))
  return snap.exists() ? snap.data() : null
}
