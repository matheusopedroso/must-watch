/*
 * Repositório — os dias de uso de cada pessoa.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/uso.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  hojeLocal,
  registrarUsoDoDia,
} from '@/services/firebase/uso.js'
