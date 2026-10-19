/*
 * Admin → Testadores: a lista pessoa por pessoa (função testadores, functions/testadores.js).
 * As regras da tela (situação, ordem, resumo): utils/testadores.js.
 */
import { chamarFuncaoFirebase } from './base.js'

export async function carregarTestadoresFirebase() {
  const r = await chamarFuncaoFirebase('testadores', {})
  return { pessoas: Array.isArray(r?.pessoas) ? r.pessoas : [], atualizadoEm: r?.atualizadoEm || Date.now() }
}
