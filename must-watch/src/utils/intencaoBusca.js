/*
 * A busca que entende frase (Busca → useBusca): além do nome, a pergunta sobre a dublagem.
 *   "filmes com a voz do Guilherme Briggs"     → voz      (os títulos dele, só filmes)
 *   "o que o Wendel Bezerra dublou"             → voz
 *   "quem dubla o Goku" / "voz do Goku"         → personagem (a busca de personagens com "Goku")
 *   "dublado pela Delart" / "estúdio Herbert"   → estúdio  (ou voz: "dublado por Briggs")
 *   "Briggs e Wendel Bezerra juntos"            → juntos   (os títulos com os dois)
 * Sem IA e sem leitura a mais: os nomes vêm do índice de dubladores e da lista de estúdios que o
 * app já guarda; a lista de títulos de um dublador é 1 leitura (a mesma da página dele, em cache).
 * Duas partes: interpretarBusca (só o texto) e responderBusca (com as consultas injetadas).
 * Testes em tests/intencao-busca.test.mjs.
 */

const normal = (t) => String(t || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[?!.,;:"“”'’]+/g, ' ').replace(/\s+/g, ' ').trim()

const PALAVRAS_MIDIA = /\b(filmes?|series?|novelas?|animes?|desenhos?|titulos?|trabalhos?|papeis|personagens?)\b/g
// o que sobra em volta do nome e não é nome
const SOBRAS = /\b(juntos?|juntas?|no brasil|em portugues|dublad[oa]s?|dublagem|brasileir[oa]s?|por favor)\b/g
const limparAlvo = (t) => normal(t).replace(PALAVRAS_MIDIA, ' ').replace(SOBRAS, ' ')
  .replace(/^(o|a|os|as|de|do|da|dos|das|pelo|pela|com)\s+/, '').replace(/\s+/g, ' ').trim()

/* "filmes" → filme; "séries", "novelas" → serie; sem palavra (ou "animes", que são os dois) → null */
export function midiaDaBusca(texto) {
  const n = normal(texto)
  if (/\bfilmes?\b/.test(n)) return 'filme'
  if (/\b(series?|novelas?)\b/.test(n)) return 'serie'
  return null
}

const REGRAS = [
  // "quem dubla o Goku", "quem fez a voz da Mulan", "quem é o dublador do Shrek"
  { tipo: 'personagem', re: /\bquem (?:dubla|dublou|dublava|faz a voz|fez a voz|e a voz|e o dublador|e a dubladora)(?: (?:de|do|da|dos|das))?(?: (?:o|a|os|as))? (.+)$/ },
  // "o que o Briggs dublou", "Briggs dublou o que"
  { tipo: 'voz', re: /^(?:o que|oque|que)? ?(?:o |a )?(.+?) (?:dublou|dubla|ja dublou)(?: o que)?$/ },
  // "títulos com a voz do Briggs", "voz do Goku" (dublador ou personagem: a resposta decide)
  { tipo: 'voz', re: /\b(?:com a voz|com voz|na voz|pela voz|a voz|voz)(?: (?:de|do|da|dos|das))? (.+)$/, ouPersonagem: true },
  // "dublado pela Delart", "dublados por Briggs" (estúdio ou dublador: a resposta decide)
  { tipo: 'voz', re: /\bdublad[oa]s? (?:por|pelo|pela|pelos|pelas|com|na|no|nos|nas) (.+)$/, ouEstudio: true },
  // "estúdio Delart", "do estúdio Herbert Richers"
  { tipo: 'estudio', re: /\bestudio(?: de dublagem)? (?:(?:de|do|da) )?(.+)$/ },
]

/*
 * O texto → a intenção, ou null quando é uma busca comum (um nome, um título).
 *   { tipo: 'voz' | 'personagem' | 'estudio' | 'juntos', alvo, alvos?, midia, ouPersonagem?, ouEstudio? }
 */
export function interpretarBusca(texto) {
  const n = normal(texto)
  if (n.length < 5 || n.split(' ').length < 2) return null
  const midia = midiaDaBusca(n)

  // dois dubladores: "Briggs e Wendel juntos", "com a voz do Briggs e do Wendel"
  const juntos = n.match(/^(?:.*?\b(?:com as vozes d[eoa]s?|com a voz d[eoa]s?|vozes d[eoa]s?|voz d[eoa]s?|com)\s+)?(.+?)\s+e\s+(?:de |do |da )?(.+?)(?:\s+junt[oa]s?)?$/)
  if (juntos && (/\bjunt[oa]s?\b/.test(n) || /\b(com|voz|vozes)\b/.test(n))) {
    const alvos = [limparAlvo(juntos[1]), limparAlvo(juntos[2])]
    if (alvos.every((a) => a.length >= 3)) return { tipo: 'juntos', alvos, alvo: alvos.join(' e '), midia }
  }

  for (const regra of REGRAS) {
    const m = n.match(regra.re)
    if (!m) continue
    const alvo = limparAlvo(m[1])
    if (alvo.length < 3) continue
    return {
      tipo: regra.tipo, alvo, midia,
      ...(regra.ouPersonagem ? { ouPersonagem: true } : {}),
      ...(regra.ouEstudio ? { ouEstudio: true } : {}),
    }
  }
  return null
}

/* o nome encontrado é mesmo o pedido? cada palavra do pedido começa uma palavra do nome ("briggs" → Guilherme Briggs) */
export function nomeBate(pedido, nome) {
  const p = normal(pedido).split(' ').filter((x) => x.length >= 2 && !['de', 'do', 'da', 'dos', 'das', 'e'].includes(x))
  const palavras = normal(nome).split(' ')
  return p.length > 0 && p.every((x) => palavras.some((w) => w.startsWith(x)))
}

/* as obras do índice de um dublador → os cartões da grade (um por título, mais novos primeiro) */
export function midiasDasObras(obras = [], midia = null) {
  const vistas = new Set()
  const saida = []
  for (const o of obras) {
    const tipo = o?.tipo === 'serie' ? 'serie' : 'filme'
    const id = Number(o?.id)
    const chave = `${tipo}:${id}`
    if (!id || vistas.has(chave) || (midia && tipo !== midia)) continue
    vistas.add(chave)
    saida.push({ chave, tipo, id, titulo: o.titulo || '', ano: o.ano ? String(o.ano) : null, poster: o.poster || null, personagem: o.personagem || null })
  }
  return saida.sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')))
}

/*
 * A resposta da intenção, com as consultas injetadas (useBusca passa as do app):
 *   buscarDublador(texto) → [{ id, nome, foto, obras }]   (índice local, sem leitura)
 *   obrasDoDublador(id)   → [obras do índice]              (1 leitura, com cache)
 *   buscarEstudio(texto)  → { id, nome } | null            (lista local)
 * → { tipo: 'voz', pessoa, midias, midia } | { tipo: 'juntos', pessoas, midias, midia }
 *   | { tipo: 'estudio', estudio } | { tipo: 'personagem', alvo } | null
 */
export async function responderBusca(intencao, { buscarDublador, obrasDoDublador, buscarEstudio }) {
  if (!intencao) return null
  const dublador = async (alvo) => (await buscarDublador(alvo)).find((d) => nomeBate(alvo, d.nome)) || null

  if (intencao.tipo === 'juntos') {
    const pessoas = await Promise.all(intencao.alvos.map(dublador))
    if (pessoas.some((p) => !p) || pessoas[0].id === pessoas[1].id) return null
    const [a, b] = await Promise.all(pessoas.map((p) => obrasDoDublador(p.id)))
    const deB = new Set(midiasDasObras(b).map((m) => m.chave))
    return { tipo: 'juntos', pessoas, midias: midiasDasObras(a, intencao.midia).filter((m) => deB.has(m.chave)), midia: intencao.midia }
  }
  if (intencao.tipo === 'voz') {
    const pessoa = await dublador(intencao.alvo)
    if (pessoa) return { tipo: 'voz', pessoa, midias: midiasDasObras(await obrasDoDublador(pessoa.id), intencao.midia), midia: intencao.midia }
    if (intencao.ouEstudio) {
      const estudio = await buscarEstudio(intencao.alvo)
      if (estudio) return { tipo: 'estudio', estudio }
    }
    return intencao.ouPersonagem ? { tipo: 'personagem', alvo: intencao.alvo } : null
  }
  if (intencao.tipo === 'estudio') {
    const estudio = await buscarEstudio(intencao.alvo)
    return estudio ? { tipo: 'estudio', estudio } : null
  }
  if (intencao.tipo === 'personagem') return { tipo: 'personagem', alvo: intencao.alvo }
  return null
}

/* o estúdio da lista (o mesmo nome, ou um que começa por ele: "herbert" → Herbert Richers) */
export function estudioDaLista(lista = [], texto = '') {
  const alvo = normal(texto)
  if (alvo.length < 3) return null
  const ativos = lista.filter((e) => e?.id && e?.nome && e.desativado !== true)
  return ativos.find((e) => normal(e.nome) === alvo)
    || ativos.find((e) => normal(e.nome).startsWith(alvo))
    || ativos.find((e) => nomeBate(alvo, e.nome))
    || null
}
