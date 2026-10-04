/*
 * Firebase — pedidos de remoção/correção (remocoes/{id}), abertos por qualquer
 * visitante (inclusive sessão anônima) a partir da página de uma pessoa.
 *   { tipo: 'foto' | 'dados' | 'outro', status: 'pendente' | 'resolvido' | 'arquivado',
 *     pessoa: { id, nome }, motivo, contato, uid, criadoEm, resolvidoEm? }
 * Regras: qualquer sessão cria (sempre pendente, com limites); só o admin lê e resolve.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'

export const TIPOS_REMOCAO = ['foto', 'dados', 'outro']
const texto = (v, max) => String(v || '').trim().slice(0, max)

export async function criarPedidoRemocaoFirebase({ tipo, pessoa, motivo, contato }) {
  if (!firebaseConfigurado || !TIPOS_REMOCAO.includes(tipo) || !pessoa?.id || !texto(motivo, 2000)) return null
  const contexto = await obterContextoFirestore()
  const usuario = contexto?.auth?.currentUser
  if (!contexto || !usuario) return null
  const { collection, addDoc } = contexto.firestore
  const registro = {
    tipo,
    status: 'pendente',
    pessoa: { id: texto(pessoa.id, 90), nome: texto(pessoa.nome, 120) },
    motivo: texto(motivo, 2000),
    contato: texto(contato, 200),
    uid: usuario.uid,
    criadoEm: Date.now(),
  }
  const ref = await addDoc(collection(contexto.db, 'remocoes'), registro)
  return { id: ref.id, ...registro }
}

// Admin: pendentes (até 200), mais antigos primeiro. Ordena no cliente (sem índice composto).
export async function listarPedidosRemocaoFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs, query, where, limit } = contexto.firestore
  const snap = await getDocs(query(collection(contexto.db, 'remocoes'), where('status', '==', 'pendente'), limit(200)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))
}

// Admin: contagem das pendentes (agregação barata, para o número da aba)
export async function contarPedidosRemocaoFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, getCount, query, where } = contexto.firestore
  try {
    return (await getCount(query(collection(contexto.db, 'remocoes'), where('status', '==', 'pendente')))).data().count
  } catch {
    return null
  }
}

export async function resolverPedidoRemocaoFirebase(id, status) {
  if (!firebaseConfigurado || !id || !['resolvido', 'arquivado'].includes(status)) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, updateDoc } = contexto.firestore
  await updateDoc(doc(contexto.db, 'remocoes', String(id)), { status, resolvidoEm: Date.now() })
  return true
}
