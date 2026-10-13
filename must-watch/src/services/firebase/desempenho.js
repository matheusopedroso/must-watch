/*
 * Firebase — medições de desempenho dos testadores (desempenho/{id}), um documento por envio
 * (~1 por aparelho por dia; services/desempenho.js):
 *   { aparelhoId, aparelho: { d, r, m, i }, amostras: [...até 60], criadoEm, expiraEm }
 * expiraEm (data) é o campo da política de TTL do Firestore: o documento some sozinho depois de
 * VALIDADE_DIAS. Regras: quem tem acesso ao beta cria; só o admin lê e apaga.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { MAX_AMOSTRAS, VALIDADE_DIAS } from '@/utils/desempenho'

const DIA = 24 * 60 * 60 * 1000

export async function enviarAmostrasFirebase({ aparelhoId, aparelho, amostras }) {
  if (!firebaseConfigurado || !Array.isArray(amostras) || !amostras.length) return false
  const ctx = await obterContextoFirestore()
  if (!ctx?.auth?.currentUser) return false
  const { collection, addDoc } = ctx.firestore
  const agora = Date.now()
  await addDoc(collection(ctx.db, 'desempenho'), {
    aparelhoId: String(aparelhoId || '').slice(0, 20),
    aparelho,
    amostras: amostras.slice(-MAX_AMOSTRAS),
    criadoEm: agora,
    expiraEm: new Date(agora + VALIDADE_DIAS * DIA),
  })
  return true
}

/* Admin: os envios dos últimos `dias` (até 1000 documentos; um por aparelho por dia) */
export async function listarDesempenhoFirebase(dias = 7) {
  if (!firebaseConfigurado) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, query, where, limit } = ctx.firestore
  const desde = Date.now() - dias * DIA
  const snap = await getDocs(query(collection(ctx.db, 'desempenho'), where('criadoEm', '>=', desde), limit(1000)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}
