/*
 * Firebase — ponto de entrada. Reexporta a API pública dos módulos por assunto,
 * para que os imports de '@/services/firebase' continuem funcionando sem mudanças.
 * Helpers internos (contexto do Firestore, índice de pessoas locais) ficam de fora.
 */
export {
  firebaseConfigurado,
  consumirErroLoginGoogle,
  inicializarAutenticacao,
  obterUsuarioFirebase,
  atualizarTokenFirebase,
  obterEstadoContaFirebase,
  entrarComGoogle,
  sairDaContaGoogle,
} from './base.js'
export {
  carregarDadosFirebase,
  carregarListasFirebase,
  salvarListasFirebase,
  carregarConfigFirebase,
  salvarConfigFirebase,
  salvarHistoricoFirebase,
  removerHistoricoFirebase,
  salvarEpisodioFirebase,
  removerEpisodioFirebase,
  limparColecaoFirebase,
} from './usuario.js'
export {
  carregarAvaliacoesPublicas,
  invalidarCacheAvaliacoesPublicas,
  salvarAvaliacaoPublicaFirebase,
  removerAvaliacaoPublicaFirebase,
  ocultarAvaliacaoPublicaFirebase,
} from './avaliacoes.js'
export {
  carregarDublagensFirebase,
  salvarFonteDublagemFirebase,
  salvarDublagensEmLoteFirebase,
  salvarDublagemFirebase,
  marcarAutoImportFirebase,
  carregarDubladoresDoAtorFirebase,
  sincronizarPessoaFirebase,
  transferirDublagensFirebase,
  carregarPerfilEDublagensDoDubladorFirebase,
  carregarDublagensDoDubladorFirebase,
  salvarPerfilDubladorFirebase,
  paginasJaImportadasFirebase,
} from './dublagens.js'
export {
  slugEstudio,
  limparNomeEstudio,
  carregarEstudiosFirebase,
  carregarObrasDoEstudioFirebase,
  definirEstudioDesativadoFirebase,
  renomearEstudioFirebase,
  salvarEstudioFirebase,
} from './estudios.js'
export {
  buscarPessoasLocaisFirebase,
  CAMPOS_PERFIL_WIKI,
  listarDubladoresIncompletosFirebase,
  listarDubladoresFirebase,
  carregarPessoaFirebase,
  carregarPessoasFirebase,
  salvarPessoaFirebase,
} from './pessoas.js'
