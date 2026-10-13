/*
 * Importação da Dublagem Wiki, na parte que é só REGRA: quem da tabela é qual ator do elenco
 * do TMDB, e se uma página é mesmo a da obra (services/importarDublagem.js usa as duas).
 * Testes em tests/correspondencia-wiki.test.mjs.
 */

const palavras = (t) => String(t || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)

const normal = (t) => palavras(t).join(' ')

/*
 * O mesmo ator escrito de jeitos diferentes na wiki e no TMDB:
 *   "Richard Castellano" = "Richard S. Castellano" (inicial do meio)
 *   "Al Pacino" = "Al Pacino"; "Robert De Niro" = "Robert DeNiro"
 *   "Talia Shire" ≠ "Talia Rose Coppola" (só o primeiro nome não basta)
 * Primeiro e último nome iguais bastam quando os dois têm nome e sobrenome.
 */
export function mesmoNomeDeAtor(a, b) {
  const x = palavras(a)
  const y = palavras(b)
  if (!x.length || !y.length) return false
  if (x.join(' ') === y.join(' ') || x.join('') === y.join('')) return true
  const semIniciais = (l) => l.filter((p) => p.length > 1)
  const xs = semIniciais(x)
  const ys = semIniciais(y)
  if (xs.length < 2 || ys.length < 2) return false
  return xs[0] === ys[0] && xs[xs.length - 1] === ys[ys.length - 1]
}

/*
 * O mesmo personagem: igual, ou um dentro do outro com pelo menos 2 palavras
 * ("Vito Corleone" ⊂ "Don Vito Corleone"). Uma palavra só ("Policial") não vale.
 */
export function mesmoPersonagem(a, b) {
  const x = normal(a)
  const y = normal(b)
  if (!x || !y) return false
  if (x === y) return true
  const [menor, maior] = x.length < y.length ? [x, y] : [y, x]
  return menor.split(' ').length >= 2 && ` ${maior} `.includes(` ${menor} `)
}

/*
 * O ator do elenco de uma linha da tabela: pelo nome (todos os da célula, em ordem), depois pelo
 * nome escrito diferente, por último pelo personagem.
 *   linha: { original, originais?, personagem }  elenco: [{ id, nome, personagem }]
 */
export function atorDaLinha(linha, elenco = []) {
  const nomes = linha.originais?.length ? linha.originais : [linha.original]
  for (const nome of nomes) {
    const exato = elenco.find((p) => normal(p.nome) === normal(nome))
    if (exato) return exato
  }
  for (const nome of nomes) {
    const parecido = elenco.find((p) => mesmoNomeDeAtor(p.nome, nome))
    if (parecido) return parecido
  }
  if (!linha.personagem) return null
  // o personagem do TMDB pode trazer dois ("Vito Corleone / Narrador")
  return elenco.find((p) => p.personagem && String(p.personagem).split(/\s+\/\s+/).some((c) => mesmoPersonagem(c, linha.personagem))) || null
}

/* "O Rei Leão (2019)" → { base: 'o rei leao', ano: '2019' }; "Heroes (série)" → { base: 'heroes', ano: null } */
export function tituloDaPagina(titulo) {
  const texto = String(titulo || '').trim()
  const parenteses = (texto.match(/\(([^)]*)\)\s*$/) || [])[1] || ''
  return {
    base: normal(texto.replace(/\s*\([^)]*\)\s*$/, '')),
    ano: (parenteses.match(/\b(18|19|20)\d{2}\b/) || [])[0] || null,
  }
}

/*
 * Esta página é a da obra? Junta as provas:
 *   casados    atores da tabela achados no elenco do TMDB
 *   tituloBate o título da página (sem "(filme)", "(2019)"…) ou o original do infobox é um dos da obra
 *   anoBate    o ano do infobox ou do título da página a 1 ano do da obra
 *   contradiz  o ano não bate E o título também não: é outra obra (continuação, remake) mesmo
 *              com elenco em comum — "O Poderoso Chefão" não serve para a Parte II
 * Confiável: sem contradição, e 3+ atores ou 1+ com título ou ano conferindo.
 *   pagina: { titulo, tituloOriginal, ano }  obra: { titulos: [..], ano }
 */
export function avaliarPagina({ titulo, tituloOriginal, ano, casados = 0 }, obra = {}) {
  const alvos = (obra.titulos || []).map(normal).filter(Boolean)
  const daPagina = tituloDaPagina(titulo)
  const tituloBate = [daPagina.base, normal(tituloOriginal)].some((t) => t && alvos.includes(t))
  const anoDaPagina = ano || daPagina.ano
  const temAnos = Boolean(anoDaPagina && obra.ano)
  const anoBate = temAnos && Math.abs(Number(anoDaPagina) - Number(obra.ano)) <= 1
  const contradiz = temAnos && !anoBate && !tituloBate
  const confiavel = !contradiz && (casados >= 3 || (casados >= 1 && (tituloBate || anoBate)))
  const pontos = casados * 2 + (tituloBate ? 3 : 0) + (anoBate ? 2 : 0) - (temAnos && !anoBate ? 3 : 0)
  // título e ano conferindo, com gente do elenco: não precisa olhar outras páginas
  const certeza = confiavel && tituloBate && anoBate
  return { confiavel, certeza, pontos, tituloBate, anoBate, contradiz }
}

/* Candidatas na ordem de quem tem mais cara de ser a página: título igual primeiro, depois a da busca */
export function ordenarCandidatas(candidatas = [], titulos = []) {
  const alvos = titulos.map(normal).filter(Boolean)
  const nota = (c) => {
    const { base } = tituloDaPagina(c.titulo)
    if (alvos.includes(base)) return 0
    if (alvos.some((a) => base.startsWith(a) || a.startsWith(base))) return 1
    return 2
  }
  return candidatas.map((c, i) => ({ c, i, n: nota(c) })).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.c)
}
