/*
 * Repositório — pedidos de remoção ou correção de dados de uma pessoa.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/remocoes.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  criarPedidoRemocaoFirebase as criarPedidoRemocao,
  listarPedidosRemocaoFirebase as listarPedidosRemocao,
  contarPedidosRemocaoFirebase as contarPedidosRemocao,
  resolverPedidoRemocaoFirebase as resolverPedidoRemocao,
  TIPOS_REMOCAO,
} from '@/services/firebase/remocoes.js'
