/*
 * Repositório — quem está usando o beta.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/testadores.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarTestadoresFirebase as carregarTestadores,
} from '@/services/firebase/testadores.js'
