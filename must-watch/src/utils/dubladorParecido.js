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
 * Apelido entre aspas: 'Patrícia "Patt" Souza' é a mesma pessoa que "Patt Souza" e que "Patrícia
 * Souza" (variantesDoNome) — a wiki e o DubLanet escrevem de jeitos diferentes.
 * Só regra; testes em tests/dublador-parecido.test.mjs.
 */
import { idLocalDe } from './pessoaLocal.js'
import { semAcentoMinusculo } from './texto.js'
export const normalizarParaComparar = (nome) => semAcentoMinusculo(nome).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const MINIMO_PARA_LETRA = 8

/* um par de dubladores, na mesma ordem dos dois lados ("Não é a mesma pessoa": indices/naoMesmaPessoa) */
export const chaveDoPar = (a, b) => [String(a), String(b)].sort().join('|')

/*
 * Os jeitos de escrever um nome com apelido entre aspas (normalizados), além do nome inteiro:
 *   'Patrícia "Patt" Souza' → ['patricia patt souza', 'patricia souza', 'patt souza']
 * Sem apelido: só o nome. As aspas podem ser " “ ” ' ‘ ’.
 */
const APELIDO = /^(.*?)\s*["“”'‘’]([^"“”'‘’]{2,30})["“”'‘’]\s*(.*)$/
export function variantesDoNome(nome) {
  const inteiro = normalizarParaComparar(nome)
  const m = String(nome || '').match(APELIDO)
  if (!m) return inteiro ? [inteiro] : []
  const [, antes, apelido, depois] = m
  return [...new Set([inteiro, normalizarParaComparar(`${antes} ${depois}`), normalizarParaComparar(`${apelido} ${depois}`)]
    .filter((v) => v && v.includes(' ')))] // só nome e sobrenome: "Patt" sozinho não identifica ninguém
}
const temApelido = (nome) => APELIDO.test(String(nome || ''))
/* dois nomes com uma variante em comum (um deles com apelido entre aspas) */
export const mesmoPeloApelido = (a, b) => {
  if (!temApelido(a) && !temApelido(b)) return false
  const va = new Set(variantesDoNome(a))
  return variantesDoNome(b).some((v) => va.has(v))
}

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
  const alvoTemApelido = temApelido(nome)
  const variantesAlvo = new Set(variantesDoNome(nome))
  let igual = null
  let parecido = null
  let peloApelido = null
  for (let i = 0; i < lista.length; i++) {
    const d = lista[i]
    const outro = nomes[i]
    if (!outro || desativado(d.id)) continue
    // apelido entre aspas de um dos lados ('Patrícia "Patt" Souza' × "Patt Souza")
    if ((alvoTemApelido || temApelido(d.nome)) && outro !== alvo && variantesDoNome(d.nome).some((v) => variantesAlvo.has(v))) {
      if (!peloApelido || (d.obras || 0) > (peloApelido.obras || 0)) peloApelido = d
      continue
    }
    if (Math.abs(outro.length - alvo.length) > 1) continue
    if (outro === alvo) {
      if (!igual || (d.obras || 0) > (igual.obras || 0)) igual = d
    } else if (parecidosNormalizados(alvo, outro) && (!parecido || (d.obras || 0) > (parecido.obras || 0))) {
      parecido = d
    }
  }
  return igual || peloApelido || parecido
}

/*
 * Os que já entraram duplicados: para cada dublador, o parecido com MAIS títulos que ele
 * (é para lá que as dublagens deveriam ir). → Map(id → alvo)
 * Compara só nomes de tamanho vizinho (agrupados pelo tamanho), não todos com todos.
 */
// naoMesma(idA, idB): o par que você já marcou como pessoas diferentes nunca volta
export function duplicadosParecidos(lista = [], desativado = () => false, naoMesma = () => false) {
  const porTamanho = new Map()
  const itens = lista.filter((d) => d?.nome && !desativado(d.id)).map((d) => ({ d, n: normalizarParaComparar(d.nome) }))
  for (const x of itens) {
    if (!porTamanho.has(x.n.length)) porTamanho.set(x.n.length, [])
    porTamanho.get(x.n.length).push(x)
  }
  const alvos = new Map()
  const escolher = (x, y) => {
    if (y.d.id === x.d.id || (y.d.obras || 0) <= (x.d.obras || 0) || naoMesma(x.d.id, y.d.id)) return
    const atual = alvos.get(x.d.id)
    if (!atual || (y.d.obras || 0) > (atual.obras || 0)) alvos.set(x.d.id, y.d)
  }
  // apelido entre aspas: quem tem uma variante em comum ('Patrícia "Patt" Souza' × "Patt Souza")
  const porVariante = new Map()
  for (const x of itens) {
    for (const v of temApelido(x.d.nome) ? variantesDoNome(x.d.nome) : [x.n]) {
      if (!porVariante.has(v)) porVariante.set(v, [])
      porVariante.get(v).push(x)
    }
  }
  for (const grupo of porVariante.values()) {
    if (grupo.length < 2 || !grupo.some((x) => temApelido(x.d.nome))) continue
    for (const x of grupo) for (const y of grupo) escolher(x, y)
  }
  for (const x of itens) {
    for (const t of [x.n.length - 1, x.n.length, x.n.length + 1]) {
      for (const y of porTamanho.get(t) || []) {
        if (parecidosNormalizados(x.n, y.n)) escolher(x, y)
      }
    }
  }
  // por último, o mesmo nome escrito de outro jeito ("Gabriela Milani" × "Gaby Milani", nome do
  // meio a mais): só para quem não achou par acima, e comparando só quem tem o mesmo sobrenome.
  // Nunca entra no "Juntar os de nome igual" (duplicadosDeNomeIgual): é para conferir um a um
  const porSobrenome = new Map()
  for (const x of itens) {
    const s = x.n.slice(x.n.lastIndexOf(' ') + 1)
    if (!x.n.includes(' ') || s.length < MINIMO_SOBRENOME) continue
    if (!porSobrenome.has(s)) porSobrenome.set(s, [])
    porSobrenome.get(s).push(x)
  }
  const jaTinham = new Set(alvos.keys())
  for (const grupo of porSobrenome.values()) {
    if (grupo.length < 2) continue
    for (const x of grupo) {
      if (jaTinham.has(x.d.id)) continue
      for (const y of grupo) if (mesmaPessoaProvavelNormalizados(x.n, y.n)) escolher(x, y)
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

/*
 * Prévia do Importar: o nome não casou com ninguém (nem igual, nem apelido, nem uma letra) e ia
 * virar pessoa nova — mas talvez seja só outro jeito de escrever alguém do app. Não troca sozinho:
 * a prévia SUGERE ("É Gaby Milani?") e você decide. → o de mais títulos, ou null.
 *   "Gabriela Milani" × "Gaby Milani"        (mesmo sobrenome, o primeiro nome começa igual: 3+ letras)
 *   "Ana Lúcia Menezes" × "Ana Menezes"      (um nome tem todas as palavras do outro, e as pontas batem)
 * Travas: sobrenome igual com 4+ letras; dois nomes no mínimo; desativado nunca.
 */
const PREFIXO_DO_PRIMEIRO_NOME = 3
const MINIMO_SOBRENOME = 4
function mesmaPessoaProvavelNormalizados(a, b) {
  if (!a || !b || a === b) return false
  const pa = a.split(' ')
  const pb = b.split(' ')
  if (pa.length < 2 || pb.length < 2) return false
  const sobrenome = pa[pa.length - 1]
  if (sobrenome !== pb[pb.length - 1] || sobrenome.length < MINIMO_SOBRENOME) return false
  // nome do meio a mais ou a menos: "Ana Lúcia Menezes" × "Ana Menezes"
  const [curto, longo] = pa.length <= pb.length ? [pa, pb] : [pb, pa]
  if (curto[0] === longo[0] && curto.every((p) => longo.includes(p))) return true
  // primeiro nome encurtado: "Gaby" × "Gabriela", "Rafa" × "Rafael" (com o resto igual)
  if (pa.length !== pb.length || pa.slice(1).join(' ') !== pb.slice(1).join(' ')) return false
  const [x, y] = [pa[0], pb[0]]
  // "Márcio" × "Márcia", "Fernando" × "Fernanda": só a última letra muda → outra pessoa
  if (x.length === y.length && x.slice(0, -1) === y.slice(0, -1)) return false
  let comum = 0
  while (comum < x.length && comum < y.length && x[comum] === y[comum]) comum++
  return comum >= PREFIXO_DO_PRIMEIRO_NOME && x[0] === y[0]
}
export const mesmaPessoaProvavel = (nomeA, nomeB) => mesmaPessoaProvavelNormalizados(normalizarParaComparar(nomeA), normalizarParaComparar(nomeB))

/*
 * Um nome é o começo do outro, com 2 palavras ou mais ("Mauro Eduardo" × "Mauro Eduardo Lima", 21/12/2026: o
 * índice tinha os dois). Só SUGERE (a prévia pergunta "É Mauro Eduardo Lima?"); nunca troca sozinho.
 */
function umComecaOOutro(a, b) {
  const [curto, longo] = [a.split(' '), b.split(' ')].sort((x, y) => x.length - y.length)
  return curto.length >= 2 && longo.length > curto.length && curto.every((p, i) => p === longo[i])
}

export function sugestaoDeMesmaPessoa(nome, lista = [], desativado = () => false) {
  const alvo = normalizarParaComparar(nome)
  if (!alvo) return null
  const nomes = nomesDaLista(lista)
  let melhor = null
  for (let i = 0; i < lista.length; i++) {
    const d = lista[i]
    if (!nomes[i] || desativado(d.id) || !(Number(d.obras) > 0)) continue
    if ((mesmaPessoaProvavelNormalizados(alvo, nomes[i]) || umComecaOOutro(alvo, nomes[i])) && (!melhor || (d.obras || 0) > (melhor.obras || 0))) melhor = d
  }
  return melhor
}

/*
 * O nome ia virar pessoa nova (sem TMDB) com o id de um cadastro que o admin DESATIVOU ("Wendel Bezera",
 * "1.07", "Fulano (1ª voz"): não recria (services/importarDublagem.js → dubladorNoTmdb).
 *   nome: como vem da wiki (já corrigido); desativadas: indices/pessoasDesativadas.pessoas;
 *   sugestao: alguém do app que parece a mesma pessoa (sugestaoDeMesmaPessoa) ou null
 * → null (o cadastro não está desativado: segue como antes) | { usar: sugestao } | { fora: true }
 */
export function destinoDeNomeDesativado(nome, desativadas = {}, sugestao = null) {
  if (!desativadas?.[idLocalDe(nome)]) return null
  return sugestao ? { usar: sugestao } : { fora: true }
}
