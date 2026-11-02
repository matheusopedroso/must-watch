/*
 * Repositório — lista de espera: o pedido de convite de cada pessoa e a fila do admin.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/listaEspera.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  lerMeuPedidoFirebase as lerMeuPedido,
  pedirConviteFirebase as pedirConvite,
  listarPedidosConviteFirebase as listarPedidosConvite,
  contarPedidosConviteFirebase as contarPedidosConvite,
  marcarPedidoConviteFirebase as marcarPedidoConvite,
  aprovarPedidoConviteFirebase as aprovarPedidoConvite,
  marcarAvisoPedidoFirebase as marcarAvisoPedido,
} from '@/services/firebase/listaEspera.js'
