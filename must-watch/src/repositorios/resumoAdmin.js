/*
 * Repositório — o resumo do painel do admin.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/resumoAdmin.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  lerResumoAdminFirebase as lerResumoAdmin,
  recalcularResumoAdminFirebase as recalcularResumoAdmin,
} from '@/services/firebase/resumoAdmin.js'
