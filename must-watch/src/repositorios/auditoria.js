/*
 * Repositório — a auditoria da automação de dublagens: problemas registrados e resolvidos.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/auditoria.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  registrarProblemaDublagemFirebase as registrarProblemaDublagem,
  resolverProblemasDublagemFirebase as resolverProblemasDublagem,
  listarProblemasDublagemFirebase as listarProblemasDublagem,
  contarProblemasDublagemFirebase as contarProblemasDublagem,
  GRUPO_DO_MOTIVO,
  idAuditoriaObra,
  idAuditoriaPagina,
} from '@/services/firebase/auditoria.js'
