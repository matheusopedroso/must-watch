/*
 * Repositório — as coleções do Must Watch (franquias e temáticas montadas pelo admin) e o catálogo
 * delas. O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/colecoes.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarCatalogoColecoesFirebase as carregarCatalogoColecoes,
  carregarColecaoFirebase as carregarColecao,
  atualizarCatalogoColecoesFirebase as atualizarCatalogoColecoes,
  salvarColecaoFirebase as salvarColecao,
  apagarColecaoFirebase as apagarColecao,
} from '@/services/firebase/colecoes.js'
