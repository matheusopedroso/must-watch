/*
 * Dublador escrito errado na wiki ("Mauro Rams", "Raquel Marinh") não vira pessoa nova: se o app
 * já tem alguém com o nome igual ou com UMA letra de diferença, a dublagem vai para ele — o que
 * tem mais títulos, quando há mais de um. Usado na importação (services/importarDublagem.js) e no
 * filtro "Parecidos" da tela de Dubladores (admin), para juntar os que já entraram duplicados.
 *
 * Travas contra juntar pessoas diferentes:
 *   - nome igual sempre vale; com uma letra de diferença, só nome com 8+ letras (nome e sobrenome)
 *   - "Márcio"/"Márcia", "Fernando"/"Fernanda": a/o no fim de uma palavra é outra pessoa
 *   - desativado (homônimo marcado por você) nunca é escolhido
 * Só regra; testes em tests/dublador-parecido.test.mjs.
 */
export const normalizarParaComparar = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const MINIMO_PARA_LETRA = 8

/*
 * a e b diferem em no máximo uma letra (troca, sobra ou falta)? → { igual, diferenca: [x, y, posicao] | null } ou null
 * (sem a matriz inteira do Levenshtein: anda pelas duas até a primeira diferença)
 */
function umaLetra(a, b) {
  if (a === b) return { igual: true, diferenca: null }
  if (Math.abs(a.length - b.length) > 1) return null
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) ? { igual: false, diferenca: [a[i], b[i], i] } : null
  const [maior, menor] = a.length > b.length ? [a, b] : [b, a]
  return maior.slice(i + 1) === menor.slice(i) ? { igual: false, diferenca: [maior[i], '', i] } : null
}

// "márcio" × "márcia", "fernando" × "fernanda": a/o (ou a/e) trocado no fim de uma palavra muda a pessoa
const PARES_DE_GENERO = new Set(['ao', 'ae'])
function soGenero(a, [x, y, i]) {
  if (!x || !y) return false // letra a mais ou a menos não é gênero
  const fimDaPalavra = i === a.length - 1 || a[i + 1] === ' '
  return fimDaPalavra && PARES_DE_GENERO.has([x, y].sort().join(''))
}

// com os dois nomes já normalizados (a busca em massa normaliza cada um uma vez só)
function parecidosNormalizados(a, b) {
  if (!a || !b) return false
  const r = umaLetra(a, b)
  if (!r) return false
  if (r.igual) return true
  if (Math.min(a.replace(/ /g, '').length, b.replace(/ /g, '').length) < MINIMO_PARA_LETRA) return false
  return !soGenero(a.length >= b.length ? a : b, r.diferenca)
}

/* a mesma pessoa? (nome igual, ou uma letra que não seja a/o de gênero, em nome de 8+ letras) */
export const nomesParecidos = (nomeA, nomeB) => parecidosNormalizados(normalizarParaComparar(nomeA), normalizarParaComparar(nomeB))

/*
 * nome lido na wiki + dubladores do app ([{ id, nome, obras }]) → o escolhido, ou null.
 * Nome igual ganha de parecido; entre os do mesmo tipo, o que tem mais títulos.
 */
// os nomes da lista normalizados uma vez só (a importação compara cada linha com a lista inteira)
const normalizados = new WeakMap()
function nomesDaLista(lista) {
  if (!normalizados.has(lista)) normalizados.set(lista, lista.map((d) => normalizarParaComparar(d?.nome)))
  return normalizados.get(lista)
}

export function dubladorDoApp(nome, lista = [], desativado = () => false) {
  const alvo = normalizarParaComparar(nome)
  if (!alvo) return null
  const nomes = nomesDaLista(lista)
  let igual = null
  let parecido = null
  for (let i = 0; i < lista.length; i++) {
    const d = lista[i]
    const outro = nomes[i]
    if (!outro || Math.abs(outro.length - alvo.length) > 1 || desativado(d.id)) continue
    if (outro === alvo) {
      if (!igual || (d.obras || 0) > (igual.obras || 0)) igual = d
    } else if (parecidosNormalizados(alvo, outro) && (!parecido || (d.obras || 0) > (parecido.obras || 0))) {
      parecido = d
    }
  }
  return igual || parecido
}

/*
 * Os que já entraram duplicados: para cada dublador, o parecido com MAIS títulos que ele
 * (é para lá que as dublagens deveriam ir). → Map(id → alvo)
 * Compara só nomes de tamanho vizinho (agrupados pelo tamanho), não todos com todos.
 */
export function duplicadosParecidos(lista = [], desativado = () => false) {
  const porTamanho = new Map()
  const itens = lista.filter((d) => d?.nome && !desativado(d.id)).map((d) => ({ d, n: normalizarParaComparar(d.nome) }))
  for (const x of itens) {
    if (!porTamanho.has(x.n.length)) porTamanho.set(x.n.length, [])
    porTamanho.get(x.n.length).push(x)
  }
  const alvos = new Map()
  for (const x of itens) {
    for (const t of [x.n.length - 1, x.n.length, x.n.length + 1]) {
      for (const y of porTamanho.get(t) || []) {
        if (y.d.id === x.d.id || (y.d.obras || 0) <= (x.d.obras || 0)) continue
        if (!parecidosNormalizados(x.n, y.n)) continue
        const atual = alvos.get(x.d.id)
        if (!atual || (y.d.obras || 0) > (atual.obras || 0)) alvos.set(x.d.id, y.d)
      }
    }
  }
  return alvos
}

/*
 * Dos duplicados, os de nome IGUAL ao do alvo (sem acento e maiúscula): seguros para juntar de uma
 * vez ("Juntar os de nome igual"). Os de uma letra de diferença ficam para conferir um a um.
 * → [{ dublador, alvo }]
 */
export function duplicadosDeNomeIgual(lista = [], alvos = new Map()) {
  return lista
    .filter((d) => alvos.has(d.id) && normalizarParaComparar(d.nome) === normalizarParaComparar(alvos.get(d.id).nome))
    .map((d) => ({ dublador: d, alvo: alvos.get(d.id) }))
}
