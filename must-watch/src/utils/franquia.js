/*
 * A página da franquia (views/FranquiaView.vue): os números que ela mostra, a partir dos filmes da
 * coleção do TMDB e do que já está no aparelho (histórico, notas, índice de dublados). Só regra,
 * sem rede. Testes em tests/franquia.test.mjs.
 */
import { NOMES_DE_GENERO } from '@/utils/queroVerHoje'

// nota só conta com votos suficientes para significar alguma coisa (o mesmo corte do cartão)
const MIN_VOTOS = 20

/* "Harry Potter: Coleção" / "Coleção Harry Potter" / "Harry Potter Collection" → "Harry Potter" */
export function nomeDaFranquia(nome) {
  return String(nome || '')
    .replace(/\s*[:\-–—]\s*cole[cç][aã]o\s*$/i, '')
    .replace(/^cole[cç][aã]o\s+(?:d[aeo]s?\s+)?/i, '')
    .replace(/\s+collection$/i, '')
    .trim()
}

/* já estreou? (sem data, ainda não) */
export const jaLancou = (filme, hoje = new Date()) => Boolean(filme?.data) && filme.data <= hoje.toISOString().slice(0, 10)

const media = (numeros) => (numeros.length ? numeros.reduce((s, n) => s + n, 0) / numeros.length : null)
const umaCasa = (n) => (n === null ? null : Math.round(n * 10) / 10)

/*
 * filmes: [{ chave, titulo, data ('AAAA-MM-DD'), nota, votos, generoIds }] na ordem de lançamento
 *   vistos      Set das chaves vistas
 *   suasNotas   { chave: 1–5 } (a sua nota no histórico)
 *   dublado     (filme) → true se tem dublagem cadastrada no app
 * → { total, lancados, emBreve, periodo, mediaTmdb, melhor, vistos, pct, proximo, suaMedia,
 *     avaliados, dublados, generos }
 */
export function resumoDaFranquia(filmes = [], { hoje = new Date(), vistos = new Set(), suasNotas = {}, dublado = () => false } = {}) {
  const lista = filmes || []
  const lancados = lista.filter((f) => jaLancou(f, hoje))
  const emBreve = lista.filter((f) => !jaLancou(f, hoje))
  const anos = lancados.map((f) => Number(f.data.slice(0, 4))).filter(Boolean)
  const comNota = lancados.filter((f) => f.nota && (f.votos || 0) >= MIN_VOTOS)
  const melhor = comNota.reduce((m, f) => (!m || f.nota > m.nota ? f : m), null)
  const vistosAqui = lancados.filter((f) => vistos.has(f.chave)).length
  const notas = lista.map((f) => suasNotas[f.chave]).filter((n) => Number(n) >= 1)
  const contagem = new Map()
  for (const f of lista) for (const id of f.generoIds || []) contagem.set(id, (contagem.get(id) || 0) + 1)
  const generos = [...contagem].sort((a, b) => b[1] - a[1]).map(([id]) => NOMES_DE_GENERO[id]).filter(Boolean).slice(0, 3)
  return {
    total: lista.length,
    lancados: lancados.length,
    emBreve: emBreve.length,
    periodo: anos.length ? { inicio: Math.min(...anos), fim: Math.max(...anos) } : null,
    mediaTmdb: umaCasa(media(comNota.map((f) => f.nota))),
    melhor,
    vistos: vistosAqui,
    pct: lancados.length ? Math.round((vistosAqui / lancados.length) * 100) : 0,
    // o próximo a ver: o primeiro já lançado, na ordem, que você não viu
    proximo: lancados.find((f) => !vistos.has(f.chave)) || null,
    suaMedia: umaCasa(media(notas.map(Number))),
    avaliados: notas.length,
    dublados: lista.filter((f) => dublado(f)).length,
    generos,
  }
}

/* "2001 – 2011" (um ano só: "2001") */
export const textoDoPeriodo = (periodo) => (!periodo ? '' : periodo.inicio === periodo.fim ? String(periodo.inicio) : `${periodo.inicio} – ${periodo.fim}`)
