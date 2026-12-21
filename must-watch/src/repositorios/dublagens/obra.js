/*
 * Repositório — dublagens: ler e gravar a dublagem de uma obra, a ficha, a fonte, a conferência e a importação automática.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/dublagens/obra.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarDublagensFirebase as carregarDublagens,
  gravarVersoesConsertadasFirebase as gravarVersoesConsertadas,
  marcarAutoImportFirebase as marcarAutoImport,
  marcarRevisaoFirebase as marcarRevisao,
  salvarDublagensEmLoteFirebase as salvarDublagensEmLote,
  salvarDublagemFirebase as salvarDublagem,
  salvarFichaDublagemFirebase as salvarFichaDublagem,
  salvarDestaqueDublagemFirebase as salvarDestaque,
  salvarFonteDublagemFirebase as salvarFonteDublagem,
  removerFonteDublagemFirebase as removerFonteDublagem,
  listarParaConferirFirebase as listarParaConferir,
  listarParaConferirPorFilaFirebase as listarParaConferirPorFila,
  contarConferenciaFirebase as contarConferencia,
  listarParaCompletarFirebase as listarParaCompletar,
  lerDublagensEmPaginasFirebase as lerDublagensEmPaginas,
  gravarPersonagensDaObraFirebase as gravarPersonagensDaObra,
  salvarCompletudeFirebase as salvarCompletude,
  marcarDublanetConferidoFirebase as marcarDublanetConferido,
  marcarDublanetDiferenteFirebase as marcarDublanetDiferente,
  listarIncompletasFirebase as listarIncompletas,
  marcarFaltaDublanetFirebase as marcarFaltaDublanet,
  contarFaltaDublanetFirebase as contarFaltaDublanet,
} from '@/services/firebase/dublagens/obra.js'
