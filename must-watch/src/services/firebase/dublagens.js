/*
 * Firebase — dublagens: dublagens/{obra}, índices dubladores/ e atoresDublados/,
 * transferência, sincronização com o TMDB e perfil de dublador.
 *
 * Este arquivo só reúne os módulos de ./dublagens/:
 *   obra        ler e gravar a dublagem de uma obra, ficha, fonte, importação automática
 *   dubladores  dubladores de um ator, sincronizar com o TMDB, transferir, perfil
 *   exclusoes   apagar dublagem, desligar do TMDB, excluir dublador (admin)
 *   importacao  páginas já importadas, origem, cobertura, fila e progresso do lote (admin)
 */
export { carregarDublagensFirebase, marcarAutoImportFirebase, salvarDublagemFirebase, salvarDublagensEmLoteFirebase, salvarFichaDublagemFirebase, salvarFonteDublagemFirebase } from './dublagens/obra.js'
export { carregarDubladoresDoAtorFirebase, carregarDublagensDoDubladorFirebase, carregarPerfilEDublagensDoDubladorFirebase, salvarPerfilDubladorFirebase, sincronizarPessoaFirebase, transferirDublagensFirebase } from './dublagens/dubladores.js'
export { apagarDublagemObraFirebase, desligarDubladorDoTmdbFirebase, excluirDubladorFirebase } from './dublagens/exclusoes.js'
export { carregarProgressoLoteFirebase, coberturaDublagemFirebase, marcarOrigemVinculosAntigosFirebase, obrasComDublagemFirebase, paginasJaImportadasFirebase, salvarProgressoLoteFirebase } from './dublagens/importacao.js'
