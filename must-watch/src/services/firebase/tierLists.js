/*
 * Firebase — Tier Lists (tierLists/{uid}_{franquia-1241}; as regras puras: utils/tierList.js).
 *   { uid, origem: { tipo, id }, nome, faixas: { S: [chaves], A, B, C, D }, capas: [pôsteres], fundo, publica, atualizadoEm }
 *   capas e fundo: só para a lista "Suas Tier Lists" (/rankear) se desenhar sem consultar a origem
 * Regras (firestore.rules): cada um lê, grava e apaga só as suas (o campo `publica` fica para o
 * link público, mais adiante). Custos: abrir a tela, 1 leitura; salvar, 1 gravação por rajada de
 * mudanças (a tela espera a pessoa parar de mexer).
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { capasDe, idDoDocumento, origemValida, paraGravar } from '@/utils/tierList'

export async function lerTierListFirebase(uid, origem) {
  const id = idDoDocumento(uid, origem)
  if (!firebaseConfigurado || !id) return null
  const ctx = await obterContextoFirestore()
  if (!ctx) return null
  const { doc, getDoc } = ctx.firestore
  const snap = await getDoc(doc(ctx.db, 'tierLists', id))
  return snap.exists() ? snap.data() : null
}

/* grava a distribuição (faixas: as listas de títulos da tela, utils/tierList.js → montarFaixas) */
export async function salvarTierListFirebase(uid, origem, { nome = '', faixas = {}, fundo = null } = {}) {
  const valida = origemValida(origem)
  const id = idDoDocumento(uid, valida)
  if (!firebaseConfigurado || !id) throw new Error('Entre na sua conta para salvar a sua Tier List.')
  const ctx = await obterContextoFirestore()
  const { doc, setDoc } = ctx.firestore
  const registro = {
    uid, origem: valida, nome: String(nome || '').slice(0, 120), faixas: paraGravar(faixas),
    capas: capasDe(faixas), fundo: typeof fundo === 'string' ? fundo.slice(0, 300) : null, publica: false, atualizadoEm: Date.now(),
  }
  await setDoc(doc(ctx.db, 'tierLists', id), registro)
  return registro
}

/* as suas Tier Lists (/rankear), da mais recente para a mais antiga: 1 leitura por Tier List */
export async function listarMinhasTierListsFirebase(uid) {
  if (!firebaseConfigurado || !uid) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, query, where } = ctx.firestore
  const snap = await getDocs(query(collection(ctx.db, 'tierLists'), where('uid', '==', uid)))
  return snap.docs.map((d) => d.data()).sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0))
}
