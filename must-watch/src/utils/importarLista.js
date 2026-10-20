/*
 * Importar uma lista de títulos (Listas → "Importar lista"): o que se cola ou o arquivo CSV vira
 * uma lista de pedidos { nome, ano, imdb?, tipo? } para procurar no TMDB
 * (composables/useImportarLista.js). Só as regras, sem rede; testes em tests/importar-lista.test.mjs.
 *
 * Texto (uma linha por título; numeração, ano e diretor são opcionais):
 *   100. Cães de Aluguel (1992) — Quentin Tarantino
 *   3) Um Sonho de Liberdade - 1994
 *   Feitiço do Tempo
 * CSV: o export de lista do IMDb (Const = tt…, que é achado pelo código, sem erro de nome), o de
 * lista do Letterboxd (Name, Year) ou qualquer um com uma coluna de título (Title, Name, Título…)
 * e, se tiver, de ano.
 */
import { lerCsv } from '@/utils/csv'
import { MAX_NOME_LISTA } from '@/utils/listas'

export const MAX_ITENS_IMPORTAR = 500

const limpar = (t) => String(t || '').replace(/\s+/g, ' ').trim()
const anoValido = (a) => {
  const n = Number(a)
  return Number.isInteger(n) && n >= 1880 && n <= 2100 ? n : null
}

/* ─── texto ─── */

/*
 * Uma linha → { nome, ano, diretor, posicao } ou null (linha vazia ou só número).
 * O diretor vem depois de " — ", " – " ou " - " (com espaços: "Spider-Man" não é cortado).
 */
export function lerLinha(linha) {
  let t = limpar(linha).replace(/^[-*•·]\s+/, '')
  if (!t) return null
  let posicao = null
  const num = /^(\d{1,4})\s*[.)ºª-]\s*(.+)$/.exec(t)
  if (num) { posicao = Number(num[1]); t = num[2].trim() }
  let diretor = ''
  const ano = (() => {
    // "Título (1994) — Diretor"
    const m = /^(.*?)\s*\((\d{4})\)\s*(?:[—–-]\s*(.*))?$/.exec(t)
    if (m && anoValido(m[2])) { t = m[1]; diretor = limpar(m[3]); return anoValido(m[2]) }
    // "Título - 1994" / "Título — 1994 — Diretor"
    const n = /^(.*?)\s+[—–-]\s+(\d{4})(?:\s+[—–-]\s+(.*))?$/.exec(t)
    if (n && anoValido(n[2])) { t = n[1]; diretor = limpar(n[3]); return anoValido(n[2]) }
    return null
  })()
  if (!ano) {
    // sem ano: "Título — Diretor"
    const d = /^(.*?)\s+[—–]\s+(.*)$/.exec(t)
    if (d) { t = d[1]; diretor = limpar(d[2]) }
  }
  const nome = limpar(t).replace(/^["“”']+|["“”']+$/g, '')
  if (!nome || /^\d+\s*[.)ºª-]?$/.test(nome)) return null
  return { nome, ano, diretor, posicao }
}

export function lerListaDeTexto(texto) {
  return String(texto || '').split(/\r?\n/).map(lerLinha).filter(Boolean)
}

/* ─── CSV ─── */

const COLUNAS_TITULO = ['title', 'name', 'título', 'titulo', 'nome', 'filme', 'movie', 'film']
const COLUNAS_ANO = ['year', 'ano', 'release year']
const COLUNAS_IMDB = ['const', 'imdb', 'imdb id', 'imdbid', 'imdb_id', 'tconst']
const COLUNAS_TIPO = ['title type', 'type', 'tipo']
const COLUNAS_POSICAO = ['position', 'posição', 'posicao', 'rank', 'ranking', '#']

const acharColuna = (cabecalho, nomes) => cabecalho.find((c) => nomes.includes(c.trim().toLowerCase()))

/* "Série de TV", "TV Series", "tvMiniSeries"… → 'serie'; filme e o resto → 'filme'; episódio → null (sai) */
export function tipoDoCsv(valor) {
  const v = String(valor || '').toLowerCase()
  if (!v) return null
  if (/epis/.test(v)) return 'episodio'
  if (/s[ée]rie|series|minis|tvseries|tvminiseries|show/.test(v)) return 'serie'
  return 'filme'
}

/*
 * O CSV → [{ nome, ano, imdb, tipo }]. O IMDb manda o título traduzido (Title) e o original
 * (Original Title): a busca usa o código, e os nomes ficam para a lista dos não achados.
 */
export function lerListaDeCsv(texto) {
  const linhas = lerCsv(texto)
  if (!linhas.length) return []
  const cabecalho = Object.keys(linhas[0])
  const cTitulo = acharColuna(cabecalho, COLUNAS_TITULO)
  const cAno = acharColuna(cabecalho, COLUNAS_ANO)
  const cImdb = acharColuna(cabecalho, COLUNAS_IMDB)
  const cTipo = acharColuna(cabecalho, COLUNAS_TIPO)
  const cPosicao = acharColuna(cabecalho, COLUNAS_POSICAO)
  const cUrl = acharColuna(cabecalho, ['url', 'letterboxd uri', 'link'])
  if (!cTitulo && !cImdb) return []
  return linhas.map((l) => {
    const imdb = (/tt\d{6,10}/.exec(l[cImdb] || '') || /tt\d{6,10}/.exec(l[cUrl] || '') || [])[0] || null
    return {
      nome: limpar(l[cTitulo]),
      ano: anoValido(String(l[cAno] || '').slice(0, 4)),
      imdb,
      tipo: tipoDoCsv(l[cTipo]),
      posicao: Number.parseInt(l[cPosicao], 10) > 0 ? Number.parseInt(l[cPosicao], 10) : null,
    }
  }).filter((p) => (p.nome || p.imdb) && p.tipo !== 'episodio')
}

/* ─── juntos ─── */

/*
 * O que veio (texto colado ou o conteúdo de um .csv) → os pedidos, sem repetir e até o teto.
 * Com numeração (o "100." da lista, a coluna Position do IMDb), vão na ordem dela: 1, 2, 3… (os sem
 * número, no fim); `numerada` diz se a lista tinha ordem. → { pedidos, repetidos, cortados, numerada }
 */
export function pedidosDaImportacao({ texto = '', csv = '' } = {}) {
  const brutos = csv ? lerListaDeCsv(csv) : lerListaDeTexto(texto)
  const vistos = new Set()
  const pedidos = []
  let repetidos = 0
  for (const p of brutos) {
    const chave = p.imdb || `${p.nome.toLocaleLowerCase('pt-BR')}|${p.ano || ''}`
    if (vistos.has(chave)) { repetidos++; continue }
    vistos.add(chave)
    pedidos.push(p)
  }
  const numerada = pedidos.some((p) => p.posicao)
  const ordenados = numerada ? ordenarPorPosicao(pedidos) : pedidos
  return { pedidos: ordenados.slice(0, MAX_ITENS_IMPORTAR), repetidos, cortados: Math.max(0, pedidos.length - MAX_ITENS_IMPORTAR), numerada }
}

/* pela posição (1, 2, 3…); quem não tem fica no fim, na ordem em que estava (sort estável) */
export function ordenarPorPosicao(itens = []) {
  return [...itens].sort((a, b) => (Number(a.posicao) || Infinity) - (Number(b.posicao) || Infinity))
}

/* o nome sugerido para a lista nova: o do arquivo, sem extensão nem código ("Top 100 do Pedro") */
export function nomeSugerido(arquivo = '') {
  const base = String(arquivo || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')
  // o IMDb e outros exportam com um código no nome (uuid): não serve de nome
  if (!base.trim() || /^[0-9a-f]{8}(\s?[0-9a-f]{4}){3}\s?[0-9a-f]{12}/i.test(base.trim()) || /^\W*$/.test(base)) return 'Lista importada'
  return limpar(base).slice(0, MAX_NOME_LISTA)
}
