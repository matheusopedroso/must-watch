/*
 * Fonte "Dublagem Wiki" (dublagem.fandom.com) — o 1º adaptador do fluxo único de importação
 * (services/fontes/index.js tem o contrato). Junta num lugar o que o modal, a importação automática
 * e o lote faziam cada um com a API da wiki (services/dublagemWiki/api.js):
 *
 *   procurar(midia, { termo, inicial })  a busca do Importar dublagem: o termo digitado; na abertura,
 *                                        o título original quando o traduzido não acha nada
 *   candidatasDaObra(midia)              as páginas prováveis da obra, para a escolha automática
 *                                        (os nomes "Título (ano)" que existem, depois a busca)
 *   ler({ titulo })                      o wikitexto + o crédito pronto (fonte) → { texto, fonte, ...página }
 *
 * A API entra por parâmetro (criarFonteWiki): os testes passam uma wiki de mentira
 * (tests/fonte-wiki.test.mjs). O comportamento é o mesmo de antes da mudança (o corpus confere a leitura).
 */
import { WIKI_NOME } from '@/utils/fontes'
import { avaliarPagina, tituloDaPagina, titulosProvaveis } from '@/utils/correspondenciaWiki'

export function criarFonteWiki(apiPromessa) {
  const api = () => apiPromessa()

  async function procurar(midia, { termo = '', inicial = false } = {}) {
    const { buscarPaginasWiki } = await api()
    let achadas = await buscarPaginasWiki(termo)
    // na abertura, tenta também o título original quando o traduzido não acha nada
    const original = midia?.tituloOriginal
    if (inicial && !achadas.length && original && original !== termo) achadas = await buscarPaginasWiki(original)
    return achadas
  }

  /*
   * As candidatas da obra, sem ler nenhuma: 1. os nomes que a wiki dá quando há obras com o mesmo nome
   * ("Aladdin (2019)"), numa consulta só; 2. a busca, primeiro com o ano (a versão certa sobe), depois só o
   * título; os outros títulos só entram se nenhuma tiver o título da obra (os brasileiros antigos por
   * último: a wiki às vezes usa o nome da época). Já achou "Título (ano)"? Não precisa buscar.
   * → { candidatas: [{ titulo, url }], titulos, ano }
   */
  async function candidatasDaObra(midia) {
    const { buscarPaginasWiki, paginasQueExistem, urlDaPagina } = await api()
    const titulos = [...new Set([midia?.titulo, midia?.tituloOriginal, ...(midia?.titulosAlternativos || [])].filter(Boolean))]
    const ano = midia?.ano ? String(midia.ano).slice(0, 4) : null
    const candidatas = []
    const juntar = (lista) => { for (const p of lista) if (!candidatas.some((c) => c.titulo === p.titulo)) candidatas.push(p) }

    juntar((await paginasQueExistem(titulosProvaveis(titulos, ano, midia?.tipo))).map((titulo) => ({ titulo, url: urlDaPagina(titulo) })))
    const comOAno = (c) => {
      const p = tituloDaPagina(c.titulo)
      return ano && p.ano === ano && avaliarPagina({ titulo: c.titulo }, { titulos }).tituloBate
    }
    if (!candidatas.some(comOAno)) {
      const termos = [...(ano && titulos[0] ? [`${titulos[0]} ${ano}`] : []), ...titulos]
      for (const termo of termos) {
        juntar(await buscarPaginasWiki(termo))
        if (candidatas.some((c) => avaliarPagina({ titulo: c.titulo }, { titulos }).tituloBate)) break
      }
    }
    return { candidatas, titulos, ano }
  }

  /* a página → { texto, fonte, titulo, url, wikitexto, pageid, revid } (texto vazio: a página não existe ou está vazia) */
  async function ler({ titulo }) {
    const { obterWikitexto, fonteDaPagina } = await api()
    const pagina = await obterWikitexto(titulo)
    return { ...pagina, texto: pagina.wikitexto || '', fonte: fonteDaPagina(pagina) }
  }

  return { id: 'wiki', nome: WIKI_NOME, origem: 'wiki', procurar, candidatasDaObra, ler }
}

/* a do app: a API de verdade, carregada só quando a fonte é usada */
export const fonteDaWiki = criarFonteWiki(() => import('@/services/dublagemWiki/api'))
