/*
 * Busca por personagem: lê UMA parte do índice indices/personagens (montado pela rotina semanal em
 * functions/personagens.js) e acha os papéis cujo nome tem todas as palavras buscadas (como
 * começo de palavra: "hom sim" acha "Homer Simpson"). Sem nenhum resultado, tenta com UMA letra
 * de diferença nas palavras de 4+ letras ("Lula Molusko" acha Lula Molusco): a parte é escolhida
 * pelas 2 primeiras letras, então o erro depois delas cai na mesma parte (sem leitura a mais).
 * A normalização e a escolha da parte são as mesmas dos dois lados (tests/personagens.test.mjs confere).
 */
import { chaveLonga, hashTexto } from '@/utils/vozes'
import { semAcentoMinusculo } from '@/utils/texto'

export const MAX_PERSONAGENS = 12
const PARADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'the', 'of', 'el', 'la', 'le', 'mr', 'mrs', 'dr', 'sr', 'sra'])

/* "Homer Simpson (voz)" / "HÓMER  SIMPSON" → "homer simpson" (o mesmo de functions/personagens.js) */
export const normalizarNome = (nome) => semAcentoMinusculo(nome).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

export const palavrasDoNome = (nome) => [...new Set(normalizarNome(nome).split(' ').filter((p) => p.length >= 2 && !PARADAS.has(p)))]
export const parteDoPrefixo = (pre, partes) => (partes > 1 ? hashTexto(pre) % partes : 0)

/* a busca → { palavras, parte } — a parte das 2 primeiras letras da 1ª palavra; null se não dá para buscar */
export function parteDaBusca(texto, partes) {
  const palavras = palavrasDoNome(texto)
  if (!palavras.length || !partes) return null
  return { palavras, parte: parteDoPrefixo(palavras[0].slice(0, 2), partes) }
}

const json = (texto, padrao) => { try { return JSON.parse(texto || '') ?? padrao } catch { return padrao } }

/*
 * Uma parte que não coube num documento vem com `extras` e segue em personagens-N-1, -2…
 * (functions/personagens.js → emBlocos): junta tudo num documento só, com as vozes renumeradas.
 */
export function juntarPartes(docs = []) {
  const validos = docs.filter(Boolean)
  if (validos.length <= 1) return validos[0] || null
  const itens = []
  const obras = {}
  const vozes = []
  for (const d of validos) {
    const base = vozes.length
    vozes.push(...json(d.vozes, []))
    Object.assign(obras, json(d.obras, {}))
    for (const [nome, curta, pos, ator] of json(d.itens, [])) itens.push([nome, curta, base + pos, ator])
  }
  return { versao: 1, itens: JSON.stringify(itens), obras: JSON.stringify(obras), vozes: JSON.stringify(vozes) }
}

/* a e b com no máximo uma letra de diferença (troca, sobra ou falta) */
function umaLetra(a, b) {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  const [maior, menor] = a.length > b.length ? [a, b] : [b, a]
  return maior.slice(i + 1) === menor.slice(i)
}

// a palavra buscada bate com a do personagem: começo exato; no modo tolerante, também o começo
// com uma letra de diferença ("molusko" × "molusco"), só para palavras de 4+ letras
const comecaCom = (p, b) => p.startsWith(b)
const comecaParecido = (p, b) => p.startsWith(b) || (b.length >= 4
  && [b.length - 1, b.length, b.length + 1].some((n) => n >= 3 && umaLetra(p.slice(0, n), b)))

/*
 * Os personagens da busca, numa parte do índice. Um por personagem × obra, com as vozes juntas:
 *   [{ chave: 'serie:456#homer simpson', personagem, obra: { chave, tipo, id, titulo, poster, ano },
 *      vozes: [{ id, nome }], atores: [nome] }]
 * Ordem: nome igual ao buscado, depois começando por ele, depois o resto; empate: mais vozes, obra mais nova.
 */
export function personagensDaBusca(docParte, texto, max = MAX_PERSONAGENS) {
  const exatos = personagensQueBatem(docParte, texto, max, comecaCom)
  return exatos.length ? exatos : personagensQueBatem(docParte, texto, max, comecaParecido)
}

/*
 * A parte do índice já lida (24/12/2026): o JSON (~2 MB, ~19 mil personagens) e as palavras de cada nome, uma vez por
 * documento — antes cada busca (e as duas passadas, exata e parecida) relia e normalizava tudo, e o celular travava.
 * WeakMap: some junto com o documento (services/firebase/indices.js guarda as partes da sessão).
 */
const partesLidas = new WeakMap()
function parteLida(docParte) {
  let lida = partesLidas.get(docParte)
  if (!lida) {
    const itens = json(docParte.itens, [])
    lida = { itens, palavras: itens.map(([personagem]) => palavrasDoNome(personagem)), obras: json(docParte.obras, {}), vozes: json(docParte.vozes, []) }
    partesLidas.set(docParte, lida)
  }
  return lida
}

function personagensQueBatem(docParte, texto, max, bate) {
  const busca = palavrasDoNome(texto)
  if (!docParte || !busca.length) return []
  const { itens, palavras: palavrasDe, obras, vozes } = parteLida(docParte)
  const grupos = new Map()
  for (let i = 0; i < itens.length; i++) {
    const [personagem, curta, posVoz, ator] = itens[i]
    const palavras = palavrasDe[i]
    if (!busca.every((b) => palavras.some((p) => bate(p, b)))) continue
    const chaveObra = chaveLonga(curta)
    const info = obras[curta]
    if (!chaveObra || !info) continue
    const norm = normalizarNome(personagem)
    const id = `${chaveObra}#${norm}`
    let g = grupos.get(id)
    if (!g) {
      const [tipo, idObra] = chaveObra.split(':')
      g = { chave: id, personagem, norm, obra: { chave: chaveObra, tipo, id: Number(idObra), titulo: info[0], poster: info[1] || null, ano: info[2] || null }, vozes: [], atores: [] }
      grupos.set(id, g)
    }
    const voz = vozes[posVoz]
    if (voz && !g.vozes.some((v) => v.id === voz[0])) g.vozes.push({ id: voz[0], nome: voz[1] })
    if (ator && !g.atores.includes(ator)) g.atores.push(ator)
  }
  const alvo = busca.join(' ')
  const nivel = (g) => (g.norm === alvo ? 0 : g.norm.startsWith(alvo) ? 1 : 2)
  return [...grupos.values()]
    .sort((a, b) => nivel(a) - nivel(b) || b.vozes.length - a.vozes.length || String(b.obra.ano || '').localeCompare(String(a.obra.ano || '')))
    .slice(0, max)
    .map(({ norm, ...g }) => g)
}
