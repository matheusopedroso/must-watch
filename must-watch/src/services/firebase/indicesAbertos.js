/*
 * Um índice aberto (indices/{id} da lista pública das regras): primeiro pela borda (services/borda.js,
 * a cópia de 1 hora no Cloudflare), e só se ela não responder, 1 leitura do Firestore — como antes.
 * Quem lê índice aberto passa por aqui: indices.js, pessoas.js (Busca e desativadas), legendas.js, tema.js.
 * E lerDocumentoAberto (abaixo), os documentos das páginas abertas: dublagens/obra.js, dublagens/dubladores.js,
 * pessoas.js (complemento) e estudios.js (o resumo, por lerPartesDoEstudioPelaBorda).
 *   → os dados do documento, ou null se ainda não existe
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { lerDocumentoPelaBorda, lerIndicePelaBorda } from '@/services/borda'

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

/*
 * Etapa 2: um documento das páginas abertas (dublagens/{obra}, dubladores/{id}, atoresDublados/{id},
 * pessoas/{id}) — primeiro a cópia de 1 hora da borda, sem ela 1 leitura. O admin lê sempre direto.
 *   → os dados do documento, ou null se não existe
 */
export async function lerDocumentoAberto(colecao, id) {
  if (!firebaseConfigurado || !id) return null
  const daBorda = await lerDocumentoPelaBorda(colecao, String(id))
  if (daBorda) return daBorda.existe ? daBorda.dados : null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, colecao, String(id)))
  return snap.exists() ? snap.data() : null
}
