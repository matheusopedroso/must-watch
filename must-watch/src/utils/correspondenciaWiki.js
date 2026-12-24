/*
 * Importação da Dublagem Wiki, na parte que é só REGRA: quem da tabela é qual ator do elenco
 * do TMDB, e se uma página é mesmo a da obra (services/importarDublagem.js usa as duas).
 * Testes em tests/correspondencia-wiki.test.mjs.
 */

const palavras = (t) => paraComparar(t).split(' ').filter(Boolean)

const normal = (t) => palavras(t).join(' ')

/*
 * Nome fora do alfabeto latino (朝倉あき): o TMDB guarda assim e a wiki escreve "Aki Asakura".
 * Para esses, a importação busca os outros nomes da pessoa no TMDB (also_known_as) e os latinos
 * entram como p.outrosNomes (completarNomesDoElenco, abaixo). Regras em utils/nomeLatino.js.
 */
import { nomeForaDoLatim, nomesLatinos } from '@/utils/nomeLatino'
import { paraComparar } from '@/utils/texto'
import { normalizarNome } from '@/utils/personagens'
export { nomeForaDoLatim, nomesLatinos }

/* romanização japonesa com e sem vogal longa: "Kôra" = "Koura" = "Kora", "Ohno" = "Ono" */
const semVogalLonga = (p) => p.replace(/ou|oo|oh(?![aeiou])/g, 'o').replace(/uu/g, 'u').replace(/ii/g, 'i').replace(/aa/g, 'a').replace(/ee/g, 'e')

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
  const [x1, xn, y1, yn] = [xs[0], xs[xs.length - 1], ys[0], ys[ys.length - 1]].map(semVogalLonga)
  // a ordem do Japão/China/Coreia (sobrenome primeiro) também vale: "Asakura Aki" = "Aki Asakura"
  return (x1 === y1 && xn === yn) || (x1 === yn && xn === y1)
}

/*
 * O mesmo personagem: igual, ou um dentro do outro com pelo menos 2 palavras
 * ("Vito Corleone" ⊂ "Don Vito Corleone"). Uma palavra só ("Policial") não vale.
 */
const semAnotacao = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '') // "Sutemaru (voz)" → "Sutemaru"
export function mesmoPersonagem(a, b) {
  const x = normal(semAnotacao(a))
  const y = normal(semAnotacao(b))
  if (!x || !y) return false
  if (x === y) return true
  const [menor, maior] = x.length < y.length ? [x, y] : [y, x]
  if (menor.split(' ').length < 2) return false
  const texto = ` ${maior} `
  const i = texto.indexOf(` ${menor} `)
  if (i < 0) return false
  /*
   * "Mãe do Hae Sung", "Pai da Nora", "Friend of Hae Sung", "Hae Sung's Mom" contêm o nome, mas são OUTRO
   * personagem (o corpus pegou em Vidas Passadas: a voz da mãe ia para o Hae Sung). "Young Hae Sung" é o mesmo.
   */
  const antes = texto.slice(0, i).trim().split(' ').pop()
  const depois = texto.slice(i + menor.length + 2).trim().split(' ')[0]
  return !LIGA_A_OUTRO.has(antes) && depois !== 's'
}
const LIGA_A_OUTRO = new Set(['do', 'da', 'de', 'dos', 'das', 'of'])

/*
 * Tratamento na frente do nome do personagem, que o TMDB põe e a ficha não ("Uncle Phol" na
 * ficha é "Phol"; "Aunt Taen", "Monk Boonma", "Nong Chompoo", "Tia Zélia"). Só sai do começo, e
 * nunca deixa o nome vazio nem só com número ("Officer" e "Policial 2" ficam como estão).
 */
const TRATAMENTOS = new Set([
  'uncle', 'aunt', 'auntie', 'father', 'mother', 'brother', 'sister', 'grandma', 'grandpa', 'grandmother', 'grandfather',
  'granny', 'old', 'young', 'little', 'big', 'mr', 'mrs', 'ms', 'miss', 'sir', 'lady', 'lord', 'master', 'madam', 'dr',
  'doctor', 'prof', 'professor', 'detective', 'det', 'officer', 'sergeant', 'sgt', 'captain', 'capt', 'lieutenant', 'lt',
  'inspector', 'agent', 'judge', 'king', 'queen', 'prince', 'princess', 'monk', 'abbot', 'pastor', 'reverend', 'rev',
  'nong', 'phi', 'p', 'khun', 'pa', 'ta', 'yai', 'luang', 'por', 'mae', 'san', 'kun', 'chan', 'sama', 'oppa', 'unnie',
  'tio', 'tia', 'padre', 'madre', 'dona', 'seu', 'sr', 'sra', 'srta', 'doutor', 'doutora', 'vovo', 'vo', 'frei', 'irma',
  'irmao', 'mestre', 'delegado', 'delegada', 'detetive', 'policial', 'agente', 'capitao', 'sargento', 'rei', 'rainha',
  'principe', 'princesa', 'don', 'dom',
])
export function semTratamento(texto) {
  const lista = palavras(semAnotacao(texto))
  let i = 0
  while (i < lista.length - 1 && TRATAMENTOS.has(lista[i])) i += 1
  const resto = lista.slice(i).join(' ')
  // sobrou só número ("Policial 2" → "2"): não é nome, fica o todo (senão "Agente 2" = "Policial 2")
  return /[a-z]{2}/.test(resto) ? resto : lista.join(' ')
}

/* quantas letras mudam de um para o outro, até `limite` (acima disso, limite + 1) */
function distancia(a, b, limite = 1) {
  if (Math.abs(a.length - b.length) > limite) return limite + 1
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const atual = [i]
    for (let j = 1; j <= b.length; j += 1) {
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    if (Math.min(...atual) > limite) return limite + 1
    anterior = atual
  }
  return anterior[b.length]
}

/*
 * O ator do elenco pelo personagem, do mais seguro ao menos:
 *   1. o mesmo personagem (mesmoPersonagem: igual ou "Vito Corleone" ⊂ "Don Vito Corleone");
 *   2. igual sem o tratamento ("Phol" = "Uncle Phol") — só se for um único no elenco;
 *   3. uma letra de diferença, sem o tratamento, com 4+ letras ("Thorn" = "Aunt Thon") — idem.
 * O personagem do TMDB pode trazer dois ("Vito Corleone / Narrador"): vale qualquer um.
 */
const personagensDe = (p) => (p?.personagem ? String(p.personagem).split(/\s+\/\s+/) : [])
/* o único do elenco com um personagem que passa no teste → { ator, noTmdb } (o personagem de lá) */
function unicoCom(elenco, teste) {
  const achados = elenco.flatMap((p) => {
    const c = personagensDe(p).find(teste)
    return c ? [{ ator: p, noTmdb: c }] : []
  })
  return achados.length === 1 ? achados[0] : null
}
/* → { ator, jeito: 'igual' | 'sem-tratamento' | 'parecido', noTmdb } ou null */
export function casarPersonagem(personagem, elenco = []) {
  const alvo = semTratamento(personagem)
  if (!alvo) return null
  for (const p of elenco) {
    const c = personagensDe(p).find((x) => mesmoPersonagem(x, personagem))
    if (c) return { ator: p, jeito: 'igual', noTmdb: c }
  }
  const semTitulo = unicoCom(elenco, (c) => semTratamento(c) === alvo)
  if (semTitulo) return { ...semTitulo, jeito: 'sem-tratamento' }
  if (alvo.replace(/ /g, '').length < 4) return null
  const parecido = unicoCom(elenco, (c) => {
    const nome = semTratamento(c)
    return nome.replace(/ /g, '').length >= 4 && distancia(nome, alvo) <= 1
  })
  return parecido ? { ...parecido, jeito: 'parecido' } : null
}
export const atorPeloPersonagem = (personagem, elenco = []) => casarPersonagem(personagem, elenco)?.ator ?? null

/*
 * O ator do elenco de uma linha da tabela: pelo nome (todos os da célula, em ordem), depois pelo
 * nome escrito diferente (inclusive os outros nomes do TMDB, p.outrosNomes), por último pelo personagem. comoCasou diz também COMO casou ('nome' ou
 * 'personagem'): pelo personagem é prova fraca — o remake tem os mesmos personagens ("Jasmine",
 * "Gênio") com outros atores. atorDaLinha devolve só o ator.
 *   linha: { original, originais?, personagem }  elenco: [{ id, nome, personagem, outrosNomes? }]
 */
const nomesDoAtor = (p) => [p.nome, ...(p.outrosNomes || [])]
/*
 * jeito: o detalhe de como casou, para a prévia mostrar (rotuloDoCasamento) e a importação
 * automática decidir (services/importarDublagem.js → linhasSeguras):
 *   nome:       igual | outro-nome (um dos outros nomes do TMDB) | grafia (mesmoNomeDeAtor)
 *   personagem: igual | sem-tratamento | parecido (casarPersonagem)
 *   escolha:    manual (o admin escolheu agora) | lembrada (numa importação anterior)
 * noTmdb: o nome ou personagem como está no TMDB, quando é diferente do da tabela.
 */
const NADA = { ator: null, como: null, jeito: null, noTmdb: null }
export function comoCasou(linha, elenco = []) {
  const nomes = linha.originais?.length ? linha.originais : [linha.original]
  for (const nome of nomes) {
    for (const p of elenco) {
      const n = nomesDoAtor(p).find((x) => normal(x) && normal(x) === normal(nome))
      if (n) return { ator: p, como: 'nome', jeito: n === p.nome ? 'igual' : 'outro-nome', noTmdb: n === p.nome ? null : n }
    }
  }
  for (const nome of nomes) {
    for (const p of elenco) {
      const n = nomesDoAtor(p).find((x) => mesmoNomeDeAtor(x, nome))
      if (n) return { ator: p, como: 'nome', jeito: 'grafia', noTmdb: n }
    }
  }
  if (!linha.personagem) return NADA
  return peloPersonagem(linha.personagem, elenco)
}

/* a linha casada só pelo personagem (comoCasou e a ficha colada, que traz o personagem à esquerda) */
export function peloPersonagem(personagem, elenco = []) {
  const r = casarPersonagem(personagem, elenco)
  if (!r) return NADA
  return { ator: r.ator, como: 'personagem', jeito: r.jeito, noTmdb: r.jeito === 'igual' ? null : r.noTmdb }
}

/*
 * O texto da prévia de importação: como a linha achou o ator. "parecido" pede conferência
 * (uma letra de diferença) e não entra na importação automática.
 *   { texto, conferir }
 */
export function rotuloDoCasamento({ como, jeito, noTmdb } = {}) {
  const tmdb = noTmdb ? ` “${noTmdb}” no TMDB` : ''
  if (como === 'nome') {
    if (jeito === 'outro-nome') return { texto: `Pelo outro nome:${tmdb}`, conferir: false }
    if (jeito === 'grafia') return { texto: `Nome escrito diferente:${tmdb}`, conferir: false }
    if (jeito === 'fora-do-elenco') return { texto: 'No TMDB, fora do elenco do título', conferir: false }
    if (jeito === 'homonimo') return { texto: 'Nome igual no TMDB (há homônimos), confira', conferir: true }
    return { texto: 'Pelo nome do ator', conferir: false }
  }
  if (como === 'escolha') {
    return { texto: jeito === 'lembrada' ? 'Escolhido por você numa importação anterior' : 'Escolhido por você', conferir: false }
  }
  if (como === 'personagem') {
    if (jeito === 'sem-tratamento') return { texto: `Pelo personagem:${tmdb}`, conferir: false }
    if (jeito === 'parecido') return { texto: `Personagem parecido, confira:${tmdb}`, conferir: true }
    return { texto: 'Pelo personagem', conferir: false }
  }
  return null
}
export const atorDaLinha = (linha, elenco = []) => comoCasou(linha, elenco).ator

/*
 * A linha da importação inteira: comoCasou e, na ficha colada, o que a ficha deixa em dúvida:
 *   - a ordem: "Ator (Personagem)" ou "Personagem (Ator)", "Ator - Personagem" ou o contrário
 *     (a ficha não diz): tenta também com os dois trocados;
 *   - só o personagem à esquerda ("Phol: Marcelo Campos"): o texto da esquerda como personagem.
 * A mesma regra na prévia (services/importarDublagem.js) e nas pendências que a rotina confere
 * (utils/pendenciasDublagem.js).
 */
export function casarLinha(linha, elenco = [], { ficha = false } = {}) {
  const pelaTabela = comoCasou(linha, elenco)
  if (pelaTabela.ator || !ficha) return pelaTabela
  if (linha.personagem) {
    const trocada = comoCasou({ original: linha.personagem, personagem: linha.original }, elenco)
    if (trocada.ator) return trocada
  }
  return peloPersonagem(linha.original, elenco)
}

/*
 * O que a importação automática (e em lote) pode gravar sozinha (services/importarDublagem.js):
 * ator do elenco ainda sem dublador e, se o ano da página não conferiu, só quem casou pelo NOME
 * do ator (pelo personagem, sem o ano, pode ser o remake de mesmo nome) — a menos que a própria
 * página já prove que é desta obra: PROVA_PELO_NOME atores casados pelo nome (novos ou já gravados
 * iguais). Um remake tem outro elenco; com 3 nomes batendo, o "pelo personagem" é deste filme
 * (18/12/2026: o lote deixava de fora o Omar Epps de Um Time Muito Louco, casado pelo personagem).
 * O personagem "parecido" (uma letra de diferença: "Thorn" ≈ "Aunt Thon") só com alguém conferindo na prévia.
 */
export const PROVA_PELO_NOME = 3
export const paginaProvadaPeloNome = (resultado) => (resultado?.linhas || [])
  .filter((l) => l.como === 'nome' && l.jeito !== 'parecido' && l.jeito !== 'homonimo').length >= PROVA_PELO_NOME
/*
 * Alguma linha casou com o ELENCO do TMDB (pelo nome ou pelo personagem; a escolha à mão e o "só o personagem" não
 * contam): sem isso nada prova que a página é da obra — uma ficha só de
 * "só o personagem" (sem ator: utils/pessoaLocal.js) ou de atores só do app, mesmo com o ano batendo, não grava
 * sozinha (22/12/2026). Vale para o lote da wiki e o do DubLanet (loteDublanet.js → linhasSegurasDaVersao).
 */
export const temAtorDoElenco = (resultado) => (resultado?.linhas || []).some((l) => l.como === 'nome' || l.como === 'personagem')
/*
 * O ator FORA do elenco do TMDB no lote (24/12/2026): a fonte traz o ator e o personagem, mas o elenco da obra no TMDB
 * não tem esse ator (anime e papéis pequenos). O lote procura o nome entre as pessoas do TMDB (motor: foraDoElenco)
 * só DEPOIS da escolha do tópico, e a linha achada assim nunca prova nada: entra só com a página provada pelo ELENCO
 * (o ano batendo com alguém do elenco, ou PROVA_PELO_NOME atores casados pelo nome), o nome igual a UMA pessoa só
 * (o homônimo fica para a prévia) e a voz nova.
 *   resultadoComFora: as linhas lidas com a procura; resultado: as mesmas, só com o elenco (a prova)
 */
export const provadaPeloElenco = (resultado, anoBate) => temAtorDoElenco(resultado) && Boolean(anoBate || paginaProvadaPeloNome(resultado))
// o personagem de linha quebrada da ficha ("1ªvoz)Joe Bucci (David Hart"): o nome à esquerda nem é o ator
const personagemQuebrado = (p) => /[()]|\b\d+\s*[ªº]?\s*voz\b|\bvoz\b/i.test(String(p || ''))
export const linhasForaDoElencoSeguras = (resultadoComFora, resultado, anoBate, { dubladores = [] } = {}) => {
  if (!provadaPeloElenco(resultado, anoBate)) return []
  // a pessoa achada que o app conhece como DUBLADOR (24/12/2026: "Sílvia Goiabeira" do lado do ator numa linha quebrada)
  const ids = new Set(dubladores.map((d) => String(d.id)))
  const nomes = new Set(dubladores.map((d) => normalizarNome(d.nome)).filter(Boolean))
  const ehDublador = (a) => ids.has(String(a.id)) || nomes.has(normalizarNome(a.nome))
  return (resultadoComFora?.linhas || []).filter((l) => l.ator && l.jeito === 'fora-do-elenco' && l.situacao === 'novo'
    && !personagemQuebrado(l.ator.personagem) && !ehDublador(l.ator))
}
export const linhasSeguras = (resultado, anoBate) => {
  if (!temAtorDoElenco(resultado)) return []
  const provada = anoBate || paginaProvadaPeloNome(resultado)
  return (resultado?.linhas || []).filter((l) => l.situacao === 'novo' && l.jeito !== 'parecido' && (provada || l.como === 'nome'))
}

/*
 * Antes de casar: elenco com nome fora do alfabeto latino ou com nome artístico de uma palavra só ganha os outros nomes da pessoa
 * (p.outrosNomes, só os latinos). Só quando alguma linha não casou pelo nome; até 60 atores, na
 * ordem do elenco. Grava no próprio objeto do elenco, então a 2ª página ou a prévia não consultam
 * de novo (quem não tem outro nome fica com []). buscar(id) → nomes (services/importarDublagem.js).
 * → true quando algum ator ganhou nome
 */
const MAX_OUTROS_NOMES = 60
const umaPalavraSo = (nome) => /^\S{3,}$/.test(String(nome || '').trim())
export async function completarNomesDoElenco(linhas = [], elenco = [], buscar) {
  if (linhas.every((l) => comoCasou(l, elenco).como === 'nome')) return false
  // nome em outro alfabeto (朝倉あき) ou nome artístico de uma palavra só (Chespirito, creditado em
  // Chaves; a wiki usa o civil, "Roberto Gómez Bolaños")
  const faltam = elenco.filter((p) => p?.id && !p.outrosNomes && (nomeForaDoLatim(p.nome) || umaPalavraSo(p.nome))).slice(0, MAX_OUTROS_NOMES)
  if (!faltam.length) return false
  await Promise.all(faltam.map(async (p) => {
    try { p.outrosNomes = nomesLatinos(await buscar(p.id)) } catch { p.outrosNomes = [] }
  }))
  return faltam.some((p) => p.outrosNomes.length)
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
 *   casados    atores da tabela achados no elenco do TMDB (porNome: só os achados pelo NOME do
 *              ator — os outros vieram pelo personagem, que um remake também tem)
 *   tituloBate o título da página (sem "(filme)", "(2019)"…) ou o original do infobox é um dos da obra
 *   anoBate    o ano do infobox ou do título da página a 1 ano do da obra
 *   contradiz  o ano não bate e não há como provar que é a mesma obra: o título também não bate
 *              (continuação: "O Poderoso Chefão" não serve para a Parte II), ou bate mas menos de
 *              2 atores casam pelo nome (remake de mesmo nome: "Aladdin" de 1992 ≠ o de 2019)
 * Confiável, sem contradição:
 *   com o ano conferindo  1+ ator com o título, ou 3+ atores
 *   sem o ano conferindo  só vale o casamento pelo nome: 1+ com o título, ou 3+
 *   pagina: { titulo, tituloOriginal, ano }  obra: { titulos: [..], ano }
 */
export function avaliarPagina({ titulo, tituloOriginal, ano, casados = 0, porNome = casados }, obra = {}) {
  const alvos = (obra.titulos || []).map(normal).filter(Boolean)
  const daPagina = tituloDaPagina(titulo)
  const tituloBate = [daPagina.base, normal(tituloOriginal)].some((t) => t && alvos.includes(t))
  const anoDaPagina = ano || daPagina.ano
  const temAnos = Boolean(anoDaPagina && obra.ano)
  const anoBate = temAnos && Math.abs(Number(anoDaPagina) - Number(obra.ano)) <= 1
  const contradiz = temAnos && !anoBate && (!tituloBate || porNome < 2)
  const confiavel = !contradiz && (anoBate
    ? casados >= 3 || (casados >= 1 && tituloBate) || porNome >= 1
    : porNome >= 3 || (porNome >= 1 && tituloBate))
  // casar pelo nome vale o dobro de casar pelo personagem
  const pontos = porNome * 2 + (casados - porNome) + (tituloBate ? 3 : 0) + (anoBate ? 2 : 0) - (temAnos && !anoBate ? 3 : 0)
  // título e ano conferindo, com gente do elenco: não precisa olhar outras páginas
  const certeza = confiavel && tituloBate && anoBate
  return { confiavel, certeza, pontos, tituloBate, anoBate, contradiz, porNome }
}

/*
 * Os nomes que a wiki costuma dar à página quando há obras com o mesmo nome — "Aladdin (2019)",
 * "Aladdin (filme de 2019)", "Aladdin (filme)" —, para conferir de uma vez se existem
 * (services/dublagemWiki/api.js → paginasQueExistem) antes da busca, que pode pôr a outra versão na frente.
 */
export function titulosProvaveis(titulos = [], ano = null, tipo = 'filme') {
  const genero = tipo === 'serie' ? 'série' : 'filme'
  const lista = []
  for (const t of [...new Set(titulos.map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 2)) {
    if (ano) lista.push(`${t} (${ano})`, `${t} (${genero} de ${ano})`)
    lista.push(`${t} (${genero})`)
  }
  return [...new Set(lista)]
}

/*
 * Candidatas na ordem de quem tem mais cara de ser a página: título igual E o ano da obra no nome
 * da página primeiro ("Aladdin (2019)"), depois título igual, depois a ordem da busca.
 */
export function ordenarCandidatas(candidatas = [], titulos = [], ano = null) {
  const alvos = titulos.map(normal).filter(Boolean)
  const nota = (c) => {
    const { base, ano: anoDaPagina } = tituloDaPagina(c.titulo)
    if (alvos.includes(base) && ano && anoDaPagina === String(ano)) return -1
    if (alvos.includes(base)) return 0
    if (alvos.some((a) => base.startsWith(a) || a.startsWith(base))) return 1
    return 2
  }
  return candidatas.map((c, i) => ({ c, i, n: nota(c) })).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.c)
}
