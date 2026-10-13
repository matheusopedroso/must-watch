/*
 * Firebase — ponto de entrada. Reexporta a API pública dos módulos por assunto
 * (pasta ./firebase/), para que os imports de '@/services/firebase' não mudem.
 * Helpers internos (contexto do Firestore, índice de pessoas locais) ficam de fora.
 */
export {
  firebaseConfigurado,
  consumirErroLoginGoogle,
  inicializarAutenticacao,
  restaurarSessaoFirebase,
  garantirUsuarioFirebase,
  obterUsuarioFirebase,
  atualizarTokenFirebase,
  obterEstadoContaFirebase,
  chamarFuncaoFirebase,
  entrarComGoogle,
  sairDaContaGoogle,
} from './firebase/base.js'
export {
  suportaAvisosPush,
  motivoIndisponivel,
  permissaoAvisos,
  tokenDesteAparelho,
  ligarAvisosPush,
  desligarAvisosPush,
  testarAvisoLocal,
  salvarInscricaoPush,
  ultimoPushRecebido,
  renovarRegistroPush,
  finalDoToken,
} from './firebase/notificacoes.js'
export {
  carregarDadosFirebase,
  carregarResetSincFirebase,
  carregarListasFirebase,
  salvarListasFirebase,
  carregarConfigFirebase,
  carregarProgressoFirebase,
  salvarConfigFirebase,
  salvarHistoricoFirebase,
  salvarHistoricoEmLoteFirebase,
  removerHistoricoFirebase,
  salvarEpisodioFirebase,
  removerEpisodioFirebase,
  limparColecaoFirebase,
  carregarAcompanhamentoFirebase,
  salvarAcompanhamentoFirebase,
} from './firebase/usuario.js'
export {
  carregarAvaliacoesPublicas,
  invalidarCacheAvaliacoesPublicas,
  salvarAvaliacaoPublicaFirebase,
  removerAvaliacaoPublicaFirebase,
  ocultarAvaliacaoPublicaFirebase,
} from './firebase/avaliacoes.js'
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
  apagarDublagemObraFirebase,
  salvarFichaDublagemFirebase,
  carregarProgressoLoteFirebase,
  salvarProgressoLoteFirebase,
  obrasComDublagemFirebase,
  excluirDubladorFirebase,
  desligarDubladorDoTmdbFirebase,
} from './firebase/dublagens.js'
export {
  slugEstudio,
  limparNomeEstudio,
  carregarEstudiosFirebase,
  carregarObrasDoEstudioFirebase,
  definirEstudioDesativadoFirebase,
  renomearEstudioFirebase,
  salvarEstudioFirebase,
  salvarDadosEstudioFirebase,
  transferirDublagensEstudioFirebase,
} from './firebase/estudios.js'
export {
  buscarPessoasLocaisFirebase,
  CAMPOS_PERFIL_WIKI,
  listarDubladoresIncompletosFirebase,
  listarDubladoresFirebase,
  carregarPessoaFirebase,
  carregarPessoasFirebase,
  salvarPessoaFirebase,
  carregarPessoasDesativadasFirebase,
  definirPessoaDesativadaFirebase,
} from './firebase/pessoas.js'
export {
  gerarCodigoConvite,
  listarConvitesFirebase,
  criarConviteFirebase,
  alterarAtivoConviteFirebase,
  resgatarConviteFirebase,
} from './firebase/convites.js'
export {
  idAuditoriaObra,
  idAuditoriaPagina,
  registrarProblemaDublagemFirebase,
  resolverProblemasDublagemFirebase,
  listarProblemasDublagemFirebase,
  contarProblemasDublagemFirebase,
} from './firebase/auditoria.js'

export {
  criarSugestaoFirebase,
  listarSugestoesPendentesFirebase,
  contarSugestoesPendentesFirebase,
  listarMinhasSugestoesFirebase,
  resolverSugestaoFirebase,
} from './firebase/sugestoes.js'

export { enviarFotoPessoaFirebase } from './firebase/imagens.js'

export {
  TIPOS_REMOCAO,
  criarPedidoRemocaoFirebase,
  listarPedidosRemocaoFirebase,
  contarPedidosRemocaoFirebase,
  resolverPedidoRemocaoFirebase,
} from './firebase/remocoes.js'

export {
  listarDubladoresParaDescricaoFirebase,
  salvarBiografiasEmLoteFirebase,
  gerarIndiceBuscaDubladoresFirebase,
  carregarApelidosDublagemFirebase,
  salvarApelidoDublagemFirebase,
  carregarIndiceBuscaDubladoresFirebase,
} from './firebase/pessoas.js'

export { gerarIndicePessoasLocaisFirebase } from './firebase/pessoas.js'

export { gerarIndicesDeLeituraFirebase, carregarVozesDasObrasFirebase, carregarCreditosFichaFirebase, carregarSaudeFirebase, carregarCoberturaFirebase, carregarDestaquesDublagemFirebase, carregarPlanosFirebase, lerPlanosDoAparelho, salvarPlanosFirebase } from './firebase/indices.js'

export { carregarGradePlutoFirebase, carregarCanaisFixosPlutoFirebase, salvarCanalFixoPlutoFirebase, atualizarGradePlutoFirebase } from './firebase/pluto.js'
export { carregarListaPublicaFirebase, carregarListasSalvasFirebase, definirListaSalvaFirebase, carregarListasPopularesFirebase, esquecerListasSalvas } from './firebase/listasPublicas.js'
