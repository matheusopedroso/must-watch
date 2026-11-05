/*
 * Repositório — os planos de maratona (utils/maratona.js).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/maratonas.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  lerMinhasMaratonasFirebase as lerMinhasMaratonas,
  salvarMaratonaFirebase as salvarMaratona,
  apagarMaratonaFirebase as apagarMaratona,
} from '@/services/firebase/maratonas.js'
