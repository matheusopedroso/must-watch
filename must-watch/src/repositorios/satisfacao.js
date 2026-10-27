/*
 * Repositório — a pesquisa de satisfação do beta.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/satisfacao.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  enviarSatisfacaoFirebase as enviarSatisfacao,
  listarSatisfacaoFirebase as listarSatisfacao,
} from '@/services/firebase/satisfacao.js'
