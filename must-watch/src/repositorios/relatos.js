/*
 * Repositório — relatos de problema dos testadores e casos da importação.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/relatos.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  criarRelatoFirebase as criarRelato,
  enviarCasoImportacaoFirebase as enviarCasoImportacao,
  listarRelatosFirebase as listarRelatos,
  contarRelatosFirebase as contarRelatos,
  resolverRelatoFirebase as resolverRelato,
} from '@/services/firebase/relatos.js'
