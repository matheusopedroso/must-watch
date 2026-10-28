/*
 * Dublagem Wiki (Fandom / MediaWiki) — busca de páginas e leitura do wikitexto.
 *
 * Conteúdo da wiki sob licença CC BY-SA: sempre exibir o crédito com link
 * para a página de origem (o app grava `fonte` junto com a dublagem).
 *
 * A API do Fandom não libera CORS para fetch, então as consultas vão por JSONP
 * direto do navegador e, se falharem, pela Cloud Function `dublagemWiki`
 * (só admin). A leitura do wikitexto continua aqui no app.
 */
/*
 * Este arquivo só reúne os módulos de src/services/dublagemWiki/ — o resto do app
 * continua importando de '@/services/dublagemWiki'. Cada módulo:
 *   api          busca, wikitexto, categorias, imagens (JSONP + Cloud Function)
 *   marcacao     limpar marcação, campos, seções, tabelas, nomes
 *   infobox      título/ano, ficha da dublagem, temporadas, estúdios
 *   interpretar  página da obra → linhas de dublagem
 *   dublanet     páginas antigas em texto corrido
 *   perfis       perfil de dublador e de estúdio
 *   textoSimples ficha colada como texto
 */
export { WIKI_BASE, WIKI_NOME } from '@/utils/fontes'
export { buscarPaginasWiki, contarPaginasDasCategorias, fonteDaPagina, listarPaginasDaCategoria, obterWikitexto, urlDaImagemWiki, urlDaPagina } from './dublagemWiki/api.js'
export { limparMarcacao, normalizarNome } from './dublagemWiki/marcacao.js'
export { lerFichaDublagem, lerInfoboxObra, lerTemporadas } from './dublagemWiki/infobox.js'
export { interpretarWikitexto } from './dublagemWiki/interpretar.js'
export { interpretarFormatoDublanet } from './dublagemWiki/dublanet.js'
export { buscarPerfilDubladorWiki, buscarPerfilEstudioWiki, lerDataOuAno, lerDataPorExtenso, lerPerfilDubladorWiki, lerPerfilEstudioWiki } from './dublagemWiki/perfis.js'
export { interpretarTextoSimples, pareceWikitexto } from './dublagemWiki/textoSimples.js'
