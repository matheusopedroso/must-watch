/*
 * Repositório — as medições de desempenho dos aparelhos dos testadores.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/desempenho.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  enviarAmostrasFirebase as enviarAmostras,
  listarDesempenhoFirebase as listarDesempenho,
} from '@/services/firebase/desempenho.js'
