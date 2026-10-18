/*
 * Firebase — lista de espera do beta (pedidosConvite/{uid}): um pedido por sessão.
 *   { nome, email, canal, origem, status: 'pendente' | 'convidado' | 'arquivado', codigo?, criadoEm, atualizadoEm? }
 * Regras: qualquer sessão (inclusive anônima, sem acesso ao beta) cria o PRÓPRIO pedido, sempre
 * pendente, e pode ler o próprio; só o admin lista, convida e arquiva.
 * As regras dos campos: utils/listaEspera.js.
 */
import { firebaseConfigurado, garantirUsuarioFirebase, obterContextoFirestore } from './base.js'
import { validarPedido, slugCanal } from '@/utils/listaEspera'

const lerPedido = (id, d = {}) => ({
  id,
  nome: String(d.nome || ''),
  email: String(d.email || ''),
  canal: String(d.canal || ''),
  origem: d.origem || null,
  status: d.status || 'pendente',
  codigo: d.codigo || null,
  criadoEm: Number(d.criadoEm || 0),
})

/* o pedido desta sessão, se já houver (para mostrar "você já está na lista") */
export async function lerMeuPedidoFirebase() {
  if (!firebaseConfigurado) return null
  const ctx = await obterContextoFirestore()
  const uid = ctx?.auth?.currentUser?.uid
  if (!uid) return null
  const { doc, getDoc } = ctx.firestore
  try {
    const snap = await getDoc(doc(ctx.db, 'pedidosConvite', uid))
    return snap.exists() ? lerPedido(snap.id, snap.data()) : null
  } catch {
    return null
  }
}

/* { nome, email, canal, origem } → o pedido gravado. Lança com a mensagem para a tela. */
export async function pedirConviteFirebase({ nome, email, canal, origem = null }) {
  const { ok, erro, dados } = validarPedido({ nome, email, canal })
  if (!ok) throw new Error(erro)
  if (!firebaseConfigurado) throw new Error('Sem conexão com o servidor agora.')
  await garantirUsuarioFirebase()
  const ctx = await obterContextoFirestore()
  const uid = ctx?.auth?.currentUser?.uid
  if (!uid) throw new Error('Sem conexão com o servidor agora.')
  const ja = await lerMeuPedidoFirebase()
  if (ja) return ja
  const { doc, setDoc } = ctx.firestore
  const registro = { ...dados, origem: slugCanal(origem) || null, status: 'pendente', criadoEm: Date.now() }
  await setDoc(doc(ctx.db, 'pedidosConvite', uid), registro)
  return lerPedido(uid, registro)
}

/* Admin: os pedidos (pendentes, ou todos para o resumo por canal), até 1000 */
export async function listarPedidosConviteFirebase({ todos = false } = {}) {
  if (!firebaseConfigurado) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, query, where, limit } = ctx.firestore
  const base = collection(ctx.db, 'pedidosConvite')
  const snap = await getDocs(todos ? query(base, limit(1000)) : query(base, where('status', '==', 'pendente'), limit(1000)))
  return snap.docs.map((d) => lerPedido(d.id, d.data())).sort((a, b) => a.criadoEm - b.criadoEm)
}

/* Admin: quantos pendentes (o número da aba) */
export async function contarPedidosConviteFirebase() {
  if (!firebaseConfigurado) return null
  const ctx = await obterContextoFirestore()
  if (!ctx) return null
  const { collection, getCount, query, where } = ctx.firestore
  try {
    return (await getCount(query(collection(ctx.db, 'pedidosConvite'), where('status', '==', 'pendente')))).data().count
  } catch {
    return null
  }
}

/* Admin: convidado (com o código) ou arquivado */
export async function marcarPedidoConviteFirebase(id, { status, codigo = null }) {
  if (!firebaseConfigurado || !id || !['convidado', 'arquivado'].includes(status)) return false
  const ctx = await obterContextoFirestore()
  if (!ctx) return false
  const { doc, updateDoc } = ctx.firestore
  await updateDoc(doc(ctx.db, 'pedidosConvite', String(id)), { status, ...(codigo ? { codigo } : {}), atualizadoEm: Date.now() })
  return true
}
