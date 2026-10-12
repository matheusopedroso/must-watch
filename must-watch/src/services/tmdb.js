/*
 * Toda comunicação com o TMDB (e o OMDb, via Cloud Function) passa por aqui.
 * As telas nunca recebem os dados crus da API: tudo sai no formato único de normalizar().
 *
 * Este arquivo só reúne os módulos de src/services/tmdb/ — as telas continuam importando
 * de '@/services/tmdb'. Para mudar algo, vá ao módulo do assunto:
 *   cliente      chave, tmdb() (timeout, retry, fila), cache e "esquecer"
 *   imagens      endereços e srcset das imagens
 *   formato      normalizar() — filme e série no mesmo objeto
 *   detalhes     detalhes completos, ficha técnica, classificação, trailers, notas
 *   series       temporadas, episódios e participação de pessoas
 *   relacionados coleção, mais deste elenco, carrossel da Início, recomendações
 *   descoberta   discover, novidades, onde assistir, populares, em alta
 *   busca        títulos, pessoas, palavras-chave e gêneros
 *   pessoas      filmografia e perfil de atores e diretores
 *   listas       por palavra-chave, por gênero e provedores
 */
export { esquecerObrasTMDB, esquecerPessoaTMDB, liberarEspacoCacheTmdb, limparCacheTMDB, temChave, tmdb } from './tmdb/cliente.js'
export { imagem, imagemFundo, srcsetCena, srcsetFundo, srcsetPoster } from './tmdb/imagens.js'
export { normalizar } from './tmdb/formato.js'
export { cenaDoTitulo, cenasDosTitulos, extrasDoCarrossel, filmesDaColecao, obrasDoElenco, posterSemTitulo, semanaAtual, titulosRelacionados } from './tmdb/relacionados.js'
export { detalhes, estreiaDoFilme, notasDoTitulo, titulosAlternativosBr, trailersDe } from './tmdb/detalhes.js'
export { detalhesEpisodio, elencoDaTemporada, episodiosDaPessoaNaSerie, episodiosDaPessoaNaTemporada, episodiosDaTemporada, resumoSerie, temporadasDaPessoaNaSerie } from './tmdb/series.js'
export { descobrir, duracaoEOnde, emAlta, lojasDoFilme, novidadeDaSerie, novidadesDoDia, ondeAssistir, popularesNoBrasil } from './tmdb/descoberta.js'
export { buscar, buscarAtores, buscarDiretores, buscarGeneros, buscarPalavrasChave, procurarFilme } from './tmdb/busca.js'
export { detalhesAtor, obrasDoAtor, origemDaPessoa } from './tmdb/pessoas.js'
export { listaProvedores, obrasDaPalavraChave, obrasDoGenero } from './tmdb/listas.js'
