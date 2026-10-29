/*
 * A base dos números de uma franquia ou coleção, sem depender de nada: o app (utils/franquia.js →
 * resumoDaFranquia, o cartão para postar) e o servidor (functions/previaLink.js, pelo
 * utils/paraServidor.js) contam do MESMO jeito — o link compartilhado diz o que a página mostra.
 * Só regra; testes em tests/franquia.test.mjs.
 *
 * Título: { data ('AAAA-MM-DD') ou ano, nota, votos } (votos ausente = a nota vale como veio)
 */

// nota só conta com votos suficientes para significar alguma coisa (o mesmo corte do cartão)
export const MIN_VOTOS = 20

/* "Harry Potter: Coleção" / "Coleção Harry Potter" / "Harry Potter Collection" → "Harry Potter" */
export function nomeDaFranquia(nome) {
  return String(nome || '')
    .replace(/\s*[:\-–—]\s*cole[cç][aã]o\s*$/i, '')
    .replace(/^cole[cç][aã]o\s+(?:d[aeo]s?\s+)?/i, '')
    .replace(/\s+collection$/i, '')
    .trim()
}

/* já estreou? Pela data; sem ela, pelo ano (as entradas de lista só têm o ano); sem nada, ainda não */
export function jaLancou(titulo, hoje = new Date()) {
  if (titulo?.data) return titulo.data <= hoje.toISOString().slice(0, 10)
  if (titulo?.ano) return Number(titulo.ano) <= hoje.getUTCFullYear()
  return false
}
export const anoDe = (t) => Number(String(t?.data || t?.ano || '').slice(0, 4)) || null

/* os que têm nota que vale (com votos suficientes) */
export const comNotaValida = (titulos = []) => titulos.filter((f) => f?.nota && (f.votos === null || f.votos === undefined || f.votos >= MIN_VOTOS))

export const media = (numeros) => (numeros.length ? numeros.reduce((s, n) => s + n, 0) / numeros.length : null)
export const umaCasa = (n) => (n === null ? null : Math.round(n * 10) / 10)

/* a média das notas (já lançados, com votos suficientes), com uma casa; null sem nenhuma */
export const mediaDasNotas = (titulos = []) => umaCasa(media(comNotaValida(titulos).map((f) => f.nota)))

/* { inicio, fim } dos anos (null sem nenhum) */
export function periodoDe(titulos = []) {
  const anos = titulos.map(anoDe).filter(Boolean)
  return anos.length ? { inicio: Math.min(...anos), fim: Math.max(...anos) } : null
}

/* "2001 – 2011" (um ano só: "2001") */
export const textoDoPeriodo = (periodo) => (!periodo ? '' : periodo.inicio === periodo.fim ? String(periodo.inicio) : `${periodo.inicio} – ${periodo.fim}`)

/* o tipo das chaves "filme:1" / "serie:2" (ou dos títulos) → como chamar o conjunto */
export function unidadeDosTitulos(chavesOuItens = []) {
  const tipoDe = (c) => (typeof c === 'string' ? c.split(':')[0] : c?.tipo || String(c?.chave || '').split(':')[0])
  const tipos = new Set(chavesOuItens.map(tipoDe).filter(Boolean))
  if (tipos.size === 1 && tipos.has('filme')) return { um: 'filme', varios: 'filmes', rotulo: 'Filmes', cabecalho: 'Os filmes' }
  if (tipos.size === 1 && tipos.has('serie')) return { um: 'série', varios: 'séries', rotulo: 'Séries', cabecalho: 'As séries' }
  return { um: 'título', varios: 'títulos', rotulo: 'Títulos', cabecalho: 'Os títulos' }
}

/* 7.4 → "7,4" */
export const notaDecimal = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/* "14 títulos · 1977 – 2023 · nota média 7,4" (o cartão para postar e a prévia do link) */
export function linhaDaColecao({ total = 0, unidade = null, periodo = null, media: nota = null } = {}) {
  const u = unidade || unidadeDosTitulos([])
  return [
    `${total} ${total === 1 ? u.um : u.varios}`,
    textoDoPeriodo(periodo),
    nota ? `nota média ${notaDecimal(nota)}` : '',
  ].filter(Boolean).join(' · ')
}
