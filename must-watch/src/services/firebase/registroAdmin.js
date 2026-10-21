/*
 * Registro das ações do admin (registroAdmin/{id}; regras de exibição em utils/registroAdmin.js).
 * Gravar não segura a tela: se falhar, a ação em si já aconteceu e só fica sem registro.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { registroDaAcao, statusDeVolta } from '@/utils/registroAdmin'

/* { acao, alvoId, rotulo, detalhe } — 1 gravação */
export async function registrarAcaoAdminFirebase(dados) {
  if (!firebaseConfigurado) return
  try {
    const ctx = await obterContextoFirestore()
    const uid = ctx?.auth?.currentUser?.uid
    const registro = registroDaAcao(dados, { uid })
    if (!ctx || !uid || !registro) return
    const { addDoc, collection } = ctx.firestore
    await addDoc(collection(ctx.db, 'registroAdmin'), registro)
  } catch (erro) {
    console.warn('[Must Watch] Ação do admin sem registro:', erro?.message || erro)
  }
}

/* os mais recentes primeiro (1 leitura por registro) */
export async function listarRegistroAdminFirebase(max = 100) {
  if (!firebaseConfigurado) return []
  const ctx = await obterContextoFirestore()
  if (!ctx) return []
  const { collection, getDocs, limit, orderBy, query } = ctx.firestore
  const snap = await getDocs(query(collection(ctx.db, 'registroAdmin'), orderBy('em', 'desc'), limit(max)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/* devolve o item à fila (status de antes) e marca o registro como desfeito */
export async function desfazerAcaoAdminFirebase(registro) {
  const volta = statusDeVolta(registro)
  if (!firebaseConfigurado || !volta || !registro?.id) return false
  const ctx = await obterContextoFirestore()
  if (!ctx) return false
  const { doc, updateDoc } = ctx.firestore
  const marca = registro.colecao === 'pedidosExclusao' ? 'respondidoEm' : 'resolvidoEm'
  await updateDoc(doc(ctx.db, registro.colecao, registro.alvoId), { status: volta, [marca]: Date.now() })
  const desfeitoEm = Date.now()
  await updateDoc(doc(ctx.db, 'registroAdmin', registro.id), { desfeitoEm })
  return desfeitoEm
}
