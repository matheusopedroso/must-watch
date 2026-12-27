/*
 * O que o servidor usa do app, para o editor gravar EXATAMENTE como o admin grava.
 * Vira functions/gerado/dublagem.cjs com `npm run build:funcoes` (vite.funcoes.config.js), que o
 * `npm run deploy:functions` já roda antes de subir. Quem lê: functions/editores.js.
 * tests/editores-servidor.test.mjs confere que o arquivo gerado está em dia com este código.
 */
export { montarGravacoesDublagem, idValidoDublagem } from './gravacoesDublagem'
export { normalizarFicha } from './fichaDublagem'
export { anoDaDublagem } from './versoesDublagem'
// a ficha do DubLanet pelo link do tópico (functions/dublanet.js)
export { fichaDoArquivoDublanet, urlArquivoDublanet, urlDoTopicoDublanet } from './fichaDublanet'
// obras com a versão trocada pela importação antiga (lista da Auditoria, rotina de domingo)
export { versoesTrocadas } from './versoesTrocadas'
export { idLocalDe } from './pessoaLocal'
export { fotoExibidaDaPessoa } from './fotoPessoa'
export { limparNomeEstudio, slugEstudio, nomesDoEstudio } from './nomeEstudio'
// "Por identificar" não é dublador: não entra nos estúdios (functions/vinculos.js)
export { naoEhNomeDePessoa, motivoDoNomeSuspeito, limparNomeDePessoa } from './nomeDePessoa'
export { idDoVideoYoutube } from './youtube'
// a cena de um especial (a prévia do link de /especial/:slug, functions/previaLink.js)
export { fundoDoEspecial } from './especiais'
// o nome do episódio quando o português é só "Episódio 4" (functions/calendario.js e notificacoes.js)
export { nomeGenerico, nomeDoEpisodio, algumGenerico } from './nomeEpisodio'
// amostras de voz do dublador (functions/amostrasVoz.js): a lista gravada e o "editor só soma"
export { limparAmostras, soSomou, audiosQueSairam, tipoDeVoz, MAX_AMOSTRAS } from './amostrasVoz'
export { compactarIndiceDublador, entradaParaGravar, dubladorExpandido, entradaExpandida, juntarPartes, partesDoIndice, parteDaObra, partesPara, OBRAS_POR_PARTE, REGISTRO_DE_PARTES, partesDoRegistro, partesDosDocs, caminhoDaEntrada, rotearGravacoesDoDublador, agruparPorDocumento } from './indiceCompacto'
export { montarIndiceBusca, dividirIndiceBusca, idParteBusca, marcaDeFalecimento } from './indiceBusca'
// "Voz oficial de" (dubladores/{id}.vozOficial; rotina de domingo, functions/vozOficial.js)
export { vozesOficiais } from './vozOficial'
export { pessoasDaFicha } from './pessoasDaFicha'
// os personagens marcantes de cada estúdio (functions/vinculos.js → reconstruirEstudios)
export { marcantesDoEstudio, chaveFotoPersonagem, MAX_MARCANTES, personagensDaObra, rotaPersonagem, slugPersonagem, caminhoDoPersonagem } from './personagensDaObra'
export { creditosDaObra, aplicarFichaNoIndice, idParteCreditos, MAXIMO_PARTE_CREDITOS } from './creditosFichaIndice'
export { analisarPersonagem, personagemDeDestaque, pesoDoPersonagem, ordenarPorDestaque, papelPrincipal } from './personagem'
// SEO: os mesmos textos e dados estruturados no HTML do servidor (previaLink) e no app (utils/seo.js)
export * from './textosSeo'
export {
  urlset, indiceDeMapas, caminhosDosTitulos, caminhosDasPessoas, caminhosDasColecoes, caminhosDosEstudios, arquivosDoMapa, arquivoDoCaminho,
  parteDaLista, partesDe, PAGINAS_FIXAS, MAXIMO_POR_ARQUIVO,
} from './mapaDoSite'
// o conteúdo de cada página aberta já no HTML do servidor (previaLink)
export {
  htmlDaObra, htmlDoPersonagem, preloadDoTopo, preloadDaFoto, htmlDaPessoa, htmlDoEstudio, obrasEVozesDoEstudio, htmlDaTemporada, htmlDoEpisodio, htmlDaColecao, vozesDaDublagem, caminhoDaPessoa, caminhoDaObra, escaparHtml,
} from './paginaServidor'
// a franquia e a coleção (a prévia do link conta os mesmos números da página)
export { nomeDaFranquia, jaLancou, mediaDasNotas, periodoDe, textoDoPeriodo, linhaDaColecao, unidadeDosTitulos } from './colecaoBase'
// a lista de estúdios num documento (indices/estudios): a rotina de domingo e o editor
export { montarIndiceEstudios, aplicarNoIndiceEstudios, VERSAO_INDICE_ESTUDIOS } from './indiceEstudios'
// os dados da página do título no HTML, para o app não pedir de novo (previaLink)
export { pedidoDetalhesTmdb, chaveTmdb, enxugarDetalhes, scriptDadosIniciais, dublagemParaHtml } from './dadosIniciais'
// as pendências da importação (linhas sem ator no elenco do TMDB): a rotina diária (functions/pendencias.js)
export { planejarPendencias, aplicarPlano, aplicarNoIndicePendencias, obrasParaConferir } from './pendenciasDublagem'
// as premiações (tela Indicados): a leitura das páginas da Wikipédia e o JSON de cada edição (functions/premios.js)
export { PREMIOS, PRIMEIRO_ANO, premioDe, categoriaDe, anosDoPremio, lerEdicao, obrasDaEdicao, montarEdicao, obraDoTmdb, fotoDaPessoa } from './premiacoes'
// o bolão do Oscar (functions/bolao.js): prazo, palpites, pontos, ranking e grupos
export {
  fechamentoDoBolao, situacaoDoBolao, limparPalpites, vencedoresDaEdicao, montarRanking, gerarCodigoGrupo, lerCodigoGrupo,
  limparNomeGrupo, MAX_MEMBROS, MAX_GRUPOS, RANKING_GERAL, precisaLembrete, mensagemLembrete, mensagemResultado, LEMBRETE_ANTES_MS,
} from './bolao'
// o plano de maratona: o aviso do dia (functions/maratona.js)
export { avisoDoDia, diaEm, horaEm } from './maratona'
// a agenda de posts do TikTok (functions/agendaTikTok.js): o horário, o que dá para agendar e os textos
export { instanteDoPost, podeAgendar, textosDoTikTok, horarioValido, horarioDoDia, ehDia, FUSO as FUSO_AGENDA } from './agendaPosts'
// a borda (Cloudflare) lida pelo servidor: functions/bordaServidor.js (etapa 3, plano claude/plano-dados-publicos-na-borda.md)
export { documentoPublico, caminhoDoDocumento, caminhoDoEstudio, caminhoDasPartesDoDublador, camposDoFirestore, caminhoDoIndice, indicePublico, ehRespostaDaBorda, comPagina, MAX_PAGINAS } from './dadosPublicos'
export { topicosDoTitulo, topicosParaAutomatico, entradasDoIndice as entradasDoIndiceDublanet, GENERO_ANIMACAO } from './indiceDublanet'
// o registro de identidades das obras (plano claude/plano-registro-de-identidades.md): o índice que a rotina monta
export { montarIndiceLigacoes, ligacoesDaObra } from './ligacoesObra'
// a conferência das importações antigas ("Mãe do X" casado com o X): a rotina lista os candidatos
export { suspeitosDeCasamento } from './suspeitosDeCasamento'
// o motor da importação (dez/2026): o mesmo do app, para o "Completar com o DubLanet" automático (functions/completarDublanet.js)
export { criarMotorDeImportacao } from './motorDeImportacao'
// as peças do "Completar com o DubLanet" automático no servidor (functions/completarDublanet.js): as mesmas do app
export { midiaParaImportacao } from './midiaParaImportacao'
export { completudeDaDublagem } from './completudeDublagem'
export { entradasDaImportacao, estudiosUsados } from './listaImportacao'
export { ehAnimacao, divergenciasDoTopico, textoDasDivergencias } from './indiceDublanet'
// o Lote do DubLanet (functions/loteDublanet.js): do tópico à obra que falta no app
export { buscaDoTopico, midiaDoResultado, ehDePortugal, indicePorNome, daAVolta, decidirTopico, ehTopicoDeVersao, rotuloDaVersao, daAVoltaDaVersao, decidirTopicoDeVersao, gruposDeVersoes, TOPICOS_DA_OBRA_COM_VERSOES, topicosDaVersaoParaImportar, linhasSegurasDaVersao, vozesDaVersao, vozesSegurasDoLote, montarFilaComVersoes, proximoDaFila, contarFila, TIPOS_DO_MANUAL, funilDoLote, projecaoDoLote, lerObrasDubladas, chaveCurta, CANDIDATOS_POR_BUSCA, montarFila, lerFila, orcamentoDaRodada, anotarNaFila, adiarNaFila, devolverAFila, filaParaGravar, LIMITE_DO_LOTE, LIMITE_DO_DIA_TODO, LIMITE_POR_OBRA, LEITURAS_DO_DIA_TODO } from './loteDublanet'
export { paginaProvadaPeloNome, PROVA_PELO_NOME } from './correspondenciaWiki'
// o dia da cota grátis (vira à meia-noite do Pacífico): o lote conta o que gastou no dia
export { diaDaCota, meiaNoiteDaCota } from './consumoFirestore'
export { lerIndiceBusca } from './indiceBusca'
export { custoDasGravacoes } from './franquiaDiaria'

// as versões do DubLanet numa obra que já tem dublagem (functions/completarDublanet.js → planoDaVersao)
export { versaoAlvoNaObra, semDivergenciasNaVersao } from './versoesDoDublanet'
export { mudaAlgo } from './semMudanca'
