/*
 * Firebase — lista de espera do beta (pedidosConvite/{uid}): um pedido por conta.
 *   { nome, email, canal, origem, google?, foto?, status, codigo?, criadoEm, aprovadoEm?, aviso?, atualizadoEm? }
 *   status: 'pendente' | 'aprovado' (conta Google, sem código) | 'convidado' (antigo, com código) | 'arquivado'
 * Regras: a conta (sem acesso ao beta) cria o PRÓPRIO pedido, sempre pendente, e pode ler o próprio;
 * com google: true, o e-mail tem de ser o da conta. Só o admin lista, convida e arquiva; aprovar é
 * a função aprovarPedidoConvite (functions/listaEspera.js), que libera o acesso na conta.
 * As regras dos campos: utils/listaEspera.js.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, garantirUsuarioFirebase, obterContextoFirestore } from './base.js'
import { validarPedido, slugCanal } from '@/utils/listaEspera'

const lerPedido = (id, d = {}) => ({
  id,
  nome: String(d.nome || ''),
  email: String(d.email || ''),
  canal: String(d.canal || ''),
  origem: d.origem || null,
  google: d.google === true,
  foto: String(d.foto || ''),
  status: d.status || 'pendente',
  codigo: d.codigo || null,
  criadoEm: Number(d.criadoEm || 0),
  aprovadoEm: Number(d.aprovadoEm || 0) || null,
  aviso: d.aviso || null,
})

/* o pedido desta conta, se já houver ("você está na lista", ou "você foi aceito") */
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

/*
 * { nome, email, canal, origem, google, foto } → o pedido gravado. Lança com a mensagem para a tela.
 * google: true = pedido feito com a conta Google (o e-mail é o da conta), que o admin aprova direto.
 */
export async function pedirConviteFirebase({ nome, email, canal, origem = null, google = false, foto = '' }) {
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
  const registro = {
    ...dados,
    origem: slugCanal(origem) || null,
    status: 'pendente',
    criadoEm: Date.now(),
    ...(google ? { google: true, foto: String(foto || '').slice(0, 500) } : {}),
  }
  await setDoc(doc(ctx.db, 'pedidosConvite', uid), registro)
  return lerPedido(uid, registro)
}

/*
 * Admin: os pedidos, até 1000 — os pendentes e os aprovados que ainda não foram avisados fora do
 * app (aviso 'pendente'), ou todos para o resumo por canal
 */
export async function listarPedidosConviteFirebase({ todos = false } = {}) {
  if (!firebaseConfigurado) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, query, where, limit } = ctx.firestore
  const base = collection(ctx.db, 'pedidosConvite')
  const consultas = todos
    ? [query(base, limit(1000))]
    : [query(base, where('status', '==', 'pendente'), limit(1000)), query(base, where('aviso', '==', 'pendente'), limit(1000))]
  const docs = (await Promise.all(consultas.map((q) => getDocs(q)))).flatMap((s) => s.docs)
  const porId = new Map(docs.map((d) => [d.id, lerPedido(d.id, d.data())]))
  return [...porId.values()].sort((a, b) => a.criadoEm - b.criadoEm)
}

/* Admin: o aviso de aprovação foi mandado à mão ('avisado'); o e-mail automático, quando houver, marca 'enviado' */
export async function marcarAvisoPedidoFirebase(id, aviso = 'avisado') {
  if (!firebaseConfigurado || !id) return false
  const ctx = await obterContextoFirestore()
  if (!ctx) return false
  const { doc, updateDoc } = ctx.firestore
  await updateDoc(doc(ctx.db, 'pedidosConvite', String(id)), { aviso, atualizadoEm: Date.now() })
  return true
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

/* Admin: aprova o pedido feito com a conta Google → { ok, codigo } (functions/listaEspera.js) */
export const aprovarPedidoConviteFirebase = (uid) => chamarFuncaoFirebase('aprovarPedidoConvite', { uid: String(uid || '') })

/* Admin: convidado (com o código) ou arquivado */
export async function marcarPedidoConviteFirebase(id, { status, codigo = null }) {
  if (!firebaseConfigurado || !id || !['convidado', 'arquivado'].includes(status)) return false
  const ctx = await obterContextoFirestore()
  if (!ctx) return false
  const { doc, updateDoc } = ctx.firestore
  await updateDoc(doc(ctx.db, 'pedidosConvite', String(id)), { status, ...(codigo ? { codigo } : {}), atualizadoEm: Date.now() })
  return true
}
