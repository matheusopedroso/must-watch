/*
 * Ajudantes da auditoria das dublagens, usados pela importação automática e pela
 * em lote. Nunca atrapalham a importação: se a gravação da auditoria falhar,
 * só fica um aviso no console.
 */
import { idAuditoriaObra, idAuditoriaPagina, registrarProblemaDublagemFirebase, resolverProblemasDublagemFirebase } from '@/services/firebase/auditoria'

export async function registrarProblemaDublagem(dados) {
  try {
    await registrarProblemaDublagemFirebase(dados)
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível registrar na auditoria:', erro)
  }
}

// O título (e/ou a página) deu certo: some da auditoria
export async function resolverProblemaDublagem({ chave = null, pagina = null } = {}) {
  try {
    await resolverProblemasDublagemFirebase([idAuditoriaObra(chave), idAuditoriaPagina(pagina)])
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível atualizar a auditoria:', erro)
  }
}

export { idAuditoriaObra, idAuditoriaPagina }
