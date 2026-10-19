/*
 * Busca por personagem: lê UMA parte do índice indices/personagens (montado pela rotina semanal em
 * functions/personagens.js) e acha os papéis cujo nome tem todas as palavras buscadas (como
 * começo de palavra: "hom sim" acha "Homer Simpson"). A normalização e a escolha da parte são as
 * mesmas dos dois lados (tests/personagens.test.mjs confere).
 */
import { chaveLonga, hashTexto } from '@/utils/vozes'

export const MAX_PERSONAGENS = 12
const PARADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'the', 'of', 'el', 'la', 'le', 'mr', 'mrs', 'dr', 'sr', 'sra'])

/* "Homer Simpson (voz)" / "HÓMER  SIMPSON" → "homer simpson" (o mesmo de functions/personagens.js) */
export const normalizarNome = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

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
 * Os personagens da busca, numa parte do índice. Um por personagem × obra, com as vozes juntas:
 *   [{ chave: 'serie:456#homer simpson', personagem, obra: { chave, tipo, id, titulo, poster, ano },
 *      vozes: [{ id, nome }], atores: [nome] }]
 * Ordem: nome igual ao buscado, depois começando por ele, depois o resto; empate: mais vozes, obra mais nova.
 */
export function personagensDaBusca(docParte, texto, max = MAX_PERSONAGENS) {
  const busca = palavrasDoNome(texto)
  if (!docParte || !busca.length) return []
  const itens = json(docParte.itens, [])
  const obras = json(docParte.obras, {})
  const vozes = json(docParte.vozes, [])
  const grupos = new Map()
  for (const [personagem, curta, posVoz, ator] of itens) {
    const palavras = palavrasDoNome(personagem)
    if (!busca.every((b) => palavras.some((p) => p.startsWith(b)))) continue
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
