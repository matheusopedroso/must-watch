/*
 * Repositório — editores: gravar como editor, pedidos de exclusão e o histórico das edições.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/editores.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  salvarComoEditorFirebase as salvarComoEditor,
  salvarFichaComoEditorFirebase as salvarFichaComoEditor,
  pedirExclusaoFirebase as pedirExclusao,
  definirEditorFirebase as definirEditor,
  carregarEdicoesFirebase as carregarEdicoes,
  marcarEdicaoDesfeitaFirebase as marcarEdicaoDesfeita,
  carregarPedidosExclusaoFirebase as carregarPedidosExclusao,
  contarPedidosExclusaoFirebase as contarPedidosExclusao,
  responderPedidoFirebase as responderPedido,
} from '@/services/firebase/editores.js'
