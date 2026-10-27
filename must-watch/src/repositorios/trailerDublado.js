/*
 * Repositório — o trailer dublado de um título.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/trailerDublado.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  buscarTrailerDubladoFirebase as buscarTrailerDublado,
  definirTrailerDubladoFirebase as definirTrailerDublado,
} from '@/services/firebase/trailerDublado.js'
