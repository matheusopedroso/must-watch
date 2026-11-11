/*
 * O mapa do site para o Google (sitemap.xml), montado pela função `mapaDoSite`
 * (functions/mapaDoSite.js) a partir dos índices que a rotina já mantém — nenhuma coleção inteira:
 *   títulos dublados  ← indices/obrasDubladas            (1 leitura)
 *   dubladores        ← indices/dubladoresBusca + partes  (1 ou 2 leituras)
 *   estúdios          ← os estúdios citados nesse mesmo índice (0 leitura a mais)
 *   coleções          ← colecoes/catalogo (1 leitura): as montadas e as franquias do TMDB
 * O CDN guarda cada arquivo por um dia: são ~7 leituras por dia, não por visita do robô.
 *
 *   /sitemap.xml                → o índice dos mapas (sitemapindex)
 *   /sitemap-paginas.xml        → as páginas fixas abertas
 *   /sitemap-titulos-1.xml …    → até MAXIMO_POR_ARQUIVO endereços cada (o limite do Google é 50 mil)
 *   /sitemap-vozes-1.xml …
 *   /sitemap-estudios.xml
 *   /sitemap-colecoes.xml
 * Só regra; testes em tests/mapa-do-site.test.mjs.
 */
import { lerIndiceBusca } from './indiceBusca'
import { chaveLonga, lerObrasDubladas } from './vozes'
import { SITE, MINIMO_TITULOS_ESTUDIO } from './textosSeo'
import { lerIndiceEstudios } from './indiceEstudios'

export const MAXIMO_POR_ARQUIVO = 40_000
// só as abertas a quem chega sem conta (a "/" é a vitrine; o resto vai para /entrar, que não é indexado)
export const PAGINAS_FIXAS = ['/', '/dubladores', '/estudios', '/redublagens', '/premios', '/sobre', '/instalar']

const escapar = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const CABECALHO = '<?xml version="1.0" encoding="UTF-8"?>\n'

/* [caminho] → <urlset> */
export function urlset(caminhos = []) {
  const urls = caminhos.map((c) => `<url><loc>${escapar(`${SITE}${c}`)}</loc></url>`).join('\n')
  return `${CABECALHO}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

/* ["sitemap-paginas.xml", …] → <sitemapindex> */
export function indiceDeMapas(arquivos = []) {
  const itens = arquivos.map((a) => `<sitemap><loc>${escapar(`${SITE}/${a}`)}</loc></sitemap>`).join('\n')
  return `${CABECALHO}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itens}\n</sitemapindex>\n`
}

/* indices/obrasDubladas → ["/titulo/filme/603", …] (na ordem do índice) */
export function caminhosDosTitulos(doc) {
  return [...lerObrasDubladas(doc)]
    .map(chaveLonga)
    .filter(Boolean)
    .map((chave) => `/titulo/${chave.replace(':', '/')}`)
}

/* documentos do índice da busca → { vozes: ["/ator/7339", …] } */
export function caminhosDasPessoas(docs = []) {
  const pessoas = docs.filter(Boolean).flatMap(lerIndiceBusca).filter((p) => p.id && p.obras > 0)
  // quem tem mais títulos primeiro: se o Google parar no meio, viu os mais procurados
  return { vozes: pessoas.sort((a, b) => b.obras - a.obras).map((p) => `/ator/${encodeURIComponent(p.id)}`) }
}

/*
 * indices/estudios (o cadastro, com os números da rotina) → ["/estudio/delart", …], os de mais
 * títulos primeiro. Antes vinham dos nomes citados nos dubladores, com lixo de importação
 * ("Inglês", "Canadá", "1-2") e estúdios de 1 título — o Google marcou esses como soft 404.
 */
export function caminhosDosEstudios(doc, minimo = MINIMO_TITULOS_ESTUDIO) {
  return lerIndiceEstudios(doc)
    .filter((e) => e.obras >= minimo)
    .sort((a, b) => b.obras - a.obras)
    .map((e) => `/estudio/${e.id}`)
}

/*
 * colecoes/catalogo ({ itens: { slug: entrada } }, src/utils/colecoes.js) → ["/colecao/terror-80",
 * "/franquia/1241", …] na ordem da faixa da Início. A franquia do TMDB vai pela página automática.
 */
export function caminhosDasColecoes(doc) {
  const entradas = Object.values(doc?.itens || {}).filter((e) => e?.slug)
  const caminhos = entradas
    .sort((a, b) => (a.ordem ?? Infinity) - (b.ordem ?? Infinity) || String(a.slug).localeCompare(String(b.slug)))
    .map((e) => (Number(e.tmdb) > 0 ? `/franquia/${Number(e.tmdb)}` : /^[a-z0-9-]{1,80}$/.test(e.slug) ? `/colecao/${e.slug}` : null))
    .filter(Boolean)
  return [...new Set(caminhos)]
}

/* quantos arquivos uma lista ocupa */
export const partesDe = (total, maximo = MAXIMO_POR_ARQUIVO) => Math.max(1, Math.ceil(total / maximo))
/* a parte n (1, 2, …) de uma lista */
export const parteDaLista = (lista, n, maximo = MAXIMO_POR_ARQUIVO) => lista.slice((n - 1) * maximo, n * maximo)

/* os arquivos do índice, sabendo quantos endereços tem cada tipo */
export function arquivosDoMapa({ titulos = 0, vozes = 0 } = {}, maximo = MAXIMO_POR_ARQUIVO) {
  return [
    'sitemap-paginas.xml',
    ...Array.from({ length: partesDe(titulos, maximo) }, (_, i) => `sitemap-titulos-${i + 1}.xml`),
    ...Array.from({ length: partesDe(vozes, maximo) }, (_, i) => `sitemap-vozes-${i + 1}.xml`),
    'sitemap-estudios.xml',
    'sitemap-colecoes.xml',
    // os personagens marcantes dos estúdios ("quem dubla o Goku"): indices/mapaPersonagens
    'sitemap-personagens.xml',
  ]
}

/* "/sitemap-titulos-2.xml" → { tipo: 'titulos', parte: 2 }; "/sitemap.xml" → { tipo: 'indice' }; outro → null */
export function arquivoDoCaminho(caminho) {
  const nome = String(caminho || '').split('?')[0].replace(/^\/+/, '')
  if (nome === 'sitemap.xml') return { tipo: 'indice' }
  if (nome === 'sitemap-paginas.xml') return { tipo: 'paginas' }
  if (nome === 'sitemap-estudios.xml') return { tipo: 'estudios' }
  if (nome === 'sitemap-colecoes.xml') return { tipo: 'colecoes' }
  if (nome === 'sitemap-personagens.xml') return { tipo: 'personagens' }
  const m = /^sitemap-(titulos|vozes)-([1-9]\d{0,2})\.xml$/.exec(nome)
  return m ? { tipo: m[1], parte: Number(m[2]) } : null
}

/* indices/mapaPersonagens → os caminhos válidos (só /personagem/…; no máximo um arquivo) */
export function caminhosDosPersonagens(doc, maximo = MAXIMO_POR_ARQUIVO) {
  return (Array.isArray(doc?.caminhos) ? doc.caminhos : [])
    .filter((c) => /^\/personagem\/(filme|serie)\/\d+\/[a-z0-9-]{1,100}$/.test(String(c)))
    .slice(0, maximo)
}
