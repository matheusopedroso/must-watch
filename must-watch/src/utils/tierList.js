/*
 * Tier List: a pessoa rankeia os títulos de uma franquia (do TMDB) ou de uma coleção do Must Watch
 * em faixas S, A, B, C e D; o que ainda não tem faixa fica em "Sem nota".
 * A tela: views/TierListView.vue; gravar e ler: repositorios/tierLists.js.
 *
 *   origem        { tipo: 'franquia' | 'colecao', id }   ('franquia' = coleção do TMDB, id numérico;
 *                 'colecao' = a do admin, id = slug)
 *   paramDaOrigem / origemDoParam   o pedaço da rota: /rankear/franquia-1241, /rankear/colecao-terror-80
 *   idDoDocumento(uid, origem)      tierLists/{uid}_{franquia-1241}: um documento por pessoa e origem
 *   montarFaixas(itens, salvas)     → { S: [itens], A, B, C, D, semNota: [itens] }
 *   paraGravar(faixas)              → { S: [chaves], … } (só as chaves; o resto vem da origem)
 *
 * Só regra, sem rede: tests/tier-list.test.mjs.
 */

/* as faixas, de cima para baixo (as cores no CSS da tela: --tier-s … --tier-d) */
export const FAIXAS = ['S', 'A', 'B', 'C', 'D']
export const SEM_NOTA = 'semNota'
/* o que uma faixa pode guardar (a maior franquia do TMDB passa pouco de 30; coleção do admin, ~100) */
export const MAX_POR_FAIXA = 120

const TIPOS = ['franquia', 'colecao']
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/

export function origemValida(origem) {
  if (!origem || !TIPOS.includes(origem.tipo)) return null
  if (origem.tipo === 'franquia') {
    const id = Number(origem.id)
    return Number.isInteger(id) && id > 0 ? { tipo: 'franquia', id } : null
  }
  const id = String(origem.id || '')
  return SLUG.test(id) ? { tipo: 'colecao', id } : null
}

export const paramDaOrigem = (origem) => {
  const valida = origemValida(origem)
  return valida ? `${valida.tipo}-${valida.id}` : ''
}

export function origemDoParam(param) {
  const texto = String(param || '')
  const traco = texto.indexOf('-')
  if (traco < 1) return null
  return origemValida({ tipo: texto.slice(0, traco), id: texto.slice(traco + 1) })
}

/* a origem de uma linha do catálogo de coleções (utils/colecoes.js): a do TMDB ou a montada */
export const origemDaEntrada = (e) => origemValida(e?.tmdb ? { tipo: 'franquia', id: e.tmdb } : { tipo: 'colecao', id: e?.slug })

/* os pôsteres da capa da Tier List salva (a lista "Suas Tier Lists"): os primeiros rankeados, de S para D */
export const MAX_CAPAS = 3
export const capasDe = (faixas = {}) => FAIXAS.flatMap((f) => faixas[f] || []).map((m) => m?.poster).filter(Boolean).slice(0, MAX_CAPAS)

export const idDoDocumento = (uid, origem) => (uid && paramDaOrigem(origem) ? `${uid}_${paramDaOrigem(origem)}` : '')

export const faixasVazias = () => Object.fromEntries([...FAIXAS, SEM_NOTA].map((f) => [f, []]))

/*
 * Os títulos da origem distribuídos pelas faixas salvas, na ordem salva. Chave salva que saiu da
 * origem some; título novo na origem (a franquia ganhou um filme) entra em "Sem nota", na ordem
 * da origem. Uma chave só vale uma vez (a primeira faixa em que aparece).
 */
export function montarFaixas(itens = [], salvas = {}) {
  const porChave = new Map((itens || []).filter((m) => m?.chave).map((m) => [m.chave, m]))
  const usadas = new Set()
  const faixas = faixasVazias()
  for (const f of FAIXAS) {
    for (const chave of Array.isArray(salvas?.[f]) ? salvas[f] : []) {
      if (!porChave.has(chave) || usadas.has(chave)) continue
      usadas.add(chave)
      faixas[f].push(porChave.get(chave))
    }
  }
  faixas[SEM_NOTA] = [...porChave.values()].filter((m) => !usadas.has(m.chave))
  return faixas
}

/* o que vai para o banco: as chaves de cada faixa ("Sem nota" não é gravada: é o resto) */
export const paraGravar = (faixas = {}) =>
  Object.fromEntries(FAIXAS.map((f) => [f, (faixas[f] || []).map((m) => m?.chave).filter(Boolean).slice(0, MAX_POR_FAIXA)]))

export const totalRankeado = (faixas = {}) => FAIXAS.reduce((soma, f) => soma + (faixas[f]?.length || 0), 0)

/* a mesma distribuição? (para não gravar o que não mudou) */
export const mesmasFaixas = (a = {}, b = {}) => FAIXAS.every((f) => (a[f] || []).join() === (b[f] || []).join())

/* move um título para outra faixa (no fim, ou na posição `indice`); devolve faixas novas */
export function mover(faixas, chave, para, indice = null) {
  if (![...FAIXAS, SEM_NOTA].includes(para)) return faixas
  let item = null
  const novas = {}
  for (const [f, lista] of Object.entries(faixas)) {
    novas[f] = lista.filter((m) => {
      if (m.chave !== chave) return true
      item = m
      return false
    })
  }
  if (!item) return faixas
  const destino = [...(novas[para] || [])]
  const pos = Number.isInteger(indice) ? Math.max(0, Math.min(indice, destino.length)) : destino.length
  destino.splice(pos, 0, item)
  novas[para] = destino
  return novas
}
