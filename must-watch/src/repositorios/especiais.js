/*
 * Repositório — as páginas especiais (/especial/:slug, utils/especiais.js).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/especiais.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarEspecialFirebase as carregarEspecial,
  listarEspeciaisFirebase as listarEspeciais,
  salvarEspecialFirebase as salvarEspecial,
  apagarEspecialFirebase as apagarEspecial,
  salvarIndiceDosEspeciaisFirebase as salvarIndiceDosEspeciais,
  contarPedidosDeAvisoFirebase as contarPedidosDeAviso,
} from '@/services/firebase/especiais.js'
