/*
 * Repositório — as imagens próprias da prévia do link (WhatsApp e redes).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/previasLink.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  publicarPreviaLinkFirebase as publicarPreviaLink,
  removerPreviaLinkFirebase as removerPreviaLink,
  caminhoDaPrevia,
} from '@/services/firebase/previasLink.js'
