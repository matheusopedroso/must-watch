/*
 * Repositório — "Vamos ver juntos?": criar o link, abrir e responder (utils/juntos.js).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/juntos.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  criarJuntosFirebase as criarJuntos,
  lerJuntosFirebase as lerJuntos,
  responderJuntosFirebase as responderJuntos,
} from '@/services/firebase/juntos.js'
