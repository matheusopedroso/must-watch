/*
 * Repositório — o registro das ações do admin e o desfazer.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/registroAdmin.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  registrarAcaoAdminFirebase as registrarAcaoAdmin,
  listarRegistroAdminFirebase as listarRegistroAdmin,
  desfazerAcaoAdminFirebase as desfazerAcaoAdmin,
} from '@/services/firebase/registroAdmin.js'
