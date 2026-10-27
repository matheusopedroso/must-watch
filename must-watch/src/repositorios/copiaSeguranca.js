/*
 * Repositório — as cópias de segurança do banco.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/copiaSeguranca.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  listarCopiasFirebase as listarCopias,
  linkDaCopiaFirebase as linkDaCopia,
  gerarCopiaAgoraFirebase as gerarCopiaAgora,
} from '@/services/firebase/copiaSeguranca.js'
