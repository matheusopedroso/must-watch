/*
 * Repositório — a conta de cada pessoa: histórico, episódios vistos, listas, preferências, progresso do Trakt e acompanhamento.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/usuario.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  carregarDadosFirebase as carregarDados,
  carregarResetSincFirebase as carregarResetSinc,
  carregarListasFirebase as carregarListas,
  salvarListasFirebase as salvarListas,
  carregarConfigFirebase as carregarConfig,
  carregarProgressoFirebase as carregarProgresso,
  salvarConfigFirebase as salvarConfig,
  salvarHistoricoFirebase as salvarHistorico,
  salvarHistoricoEmLoteFirebase as salvarHistoricoEmLote,
  salvarEpisodiosEmLoteFirebase as salvarEpisodiosEmLote,
  removerHistoricoFirebase as removerHistorico,
  salvarEpisodioFirebase as salvarEpisodio,
  removerEpisodioFirebase as removerEpisodio,
  limparColecaoFirebase as limparColecao,
  carregarAcompanhamentoFirebase as carregarAcompanhamento,
  salvarAcompanhamentoFirebase as salvarAcompanhamento,
} from '@/services/firebase/usuario.js'
