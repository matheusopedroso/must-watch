/*
 * Ajudantes da auditoria das dublagens, usados pela importação automática e pela
 * em lote. Nunca atrapalham a importação: se a gravação da auditoria falhar,
 * só fica um aviso no console.
 */
// registrarProblemaDublagem também é o nome da função deste arquivo: a do banco entra como registrarNoBanco
import { idAuditoriaObra, idAuditoriaPagina, registrarProblemaDublagem as registrarNoBanco, resolverProblemasDublagem } from '@/repositorios/auditoria'

export async function registrarProblemaDublagem(dados) {
  try {
    await registrarNoBanco(dados)
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível registrar na auditoria:', erro)
  }
}

// O título (e/ou a página) deu certo: some da auditoria
export async function resolverProblemaDublagem({ chave = null, pagina = null } = {}) {
  try {
    await resolverProblemasDublagem([idAuditoriaObra(chave), idAuditoriaPagina(pagina)])
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível atualizar a auditoria:', erro)
  }
}

export { idAuditoriaObra, idAuditoriaPagina }
