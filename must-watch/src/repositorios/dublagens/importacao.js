/*
 * Repositório — dublagens: páginas da wiki já importadas, obras com dublagem e o progresso da importação em lote (admin).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/dublagens/importacao.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  paginasJaImportadasFirebase as paginasJaImportadas,
  obrasComDublagemFirebase as obrasComDublagem,
  carregarProgressoLoteFirebase as carregarProgressoLote,
  carregarProgressosLoteFirebase as carregarProgressosLote,
  salvarProgressoLoteFirebase as salvarProgressoLote,
} from '@/services/firebase/dublagens/importacao.js'
