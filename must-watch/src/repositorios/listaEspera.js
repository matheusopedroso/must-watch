/*
 * Repositório — lista de espera: a fila do admin (os pedidos de convite do beta fechado, que acabou em nov/2026).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/listaEspera.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  listarPedidosConviteFirebase as listarPedidosConvite,
  contarPedidosConviteFirebase as contarPedidosConvite,
  marcarPedidoConviteFirebase as marcarPedidoConvite,
  aprovarPedidoConviteFirebase as aprovarPedidoConvite,
  marcarAvisoPedidoFirebase as marcarAvisoPedido,
} from '@/services/firebase/listaEspera.js'
