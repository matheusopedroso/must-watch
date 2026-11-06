/*
 * Repositório — as Tier Lists (utils/tierList.js).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/tierLists.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  lerTierListFirebase as lerTierList,
  salvarTierListFirebase as salvarTierList,
  listarMinhasTierListsFirebase as listarMinhasTierLists,
} from '@/services/firebase/tierLists.js'
