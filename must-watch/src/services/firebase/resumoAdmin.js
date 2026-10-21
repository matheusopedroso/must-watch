/*
 * Saúde do beta (Admin → Visão geral): o resumo que o servidor calcula todo dia às 6h
 * (functions/resumoAdmin.js) em admin/resumo. 1 leitura ao abrir; "Atualizar" recalcula na hora.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore } from './base.js'

export async function lerResumoAdminFirebase() {
  if (!firebaseConfigurado) return null
  const ctx = await obterContextoFirestore()
  if (!ctx) return null
  const { doc, getDoc } = ctx.firestore
  const snap = await getDoc(doc(ctx.db, 'admin', 'resumo'))
  return snap.exists() ? snap.data() : null
}

export const recalcularResumoAdminFirebase = () => chamarFuncaoFirebase('resumoAdminAgora', {})
