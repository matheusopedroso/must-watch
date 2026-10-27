/*
 * Repositório — os links diretos de cada streaming (Onde assistir).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/streamingLinks.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  buscarLinksDeStreaming,
} from '@/services/firebase/streamingLinks.js'
