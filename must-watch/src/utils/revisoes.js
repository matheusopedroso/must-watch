/*
 * Ver de novo um filme ("Vi de novo", no ⋮ Mais da página do filme). O item do histórico guarda
 * a primeira vez em `quando` (ou `ultimaAssistidaEm`, do Trakt) e cada revisão em `revisoes`
 * ([ms], da mais velha para a mais nova). Só regra; testes em tests/revisoes.test.mjs.
 *
 *   sessoesDoItem(item)            → [ms]: todas as vezes com data (a 1ª e as revisões)
 *   ultimaVez(item)                → ms da vez mais recente (ou null)
 *   vezesQueViu(item)              → 1 + revisões (0 sem item)
 *   comRevisao(item, agora)        → o item com mais uma vez
 *   semRevisao(item, ms)           → o item sem aquela revisão (o Desfazer)
 *   trocarUltimaVez(item, quando)  → o dia corrigido vai para a vez mais recente ("Visto em…")
 */
const lista = (item) => (Array.isArray(item?.revisoes) ? item.revisoes.map(Number).filter((n) => n > 0) : [])
const ordenar = (datas) => [...datas].sort((a, b) => a - b)

export function sessoesDoItem(item) {
  const primeira = Number(item?.quando || 0) || Number(item?.ultimaAssistidaEm || 0)
  return [...(primeira ? [primeira] : []), ...lista(item)]
}

export function ultimaVez(item) {
  const datas = [...sessoesDoItem(item), Number(item?.ultimaAssistidaEm || 0)].filter(Boolean)
  return datas.length ? Math.max(...datas) : null
}

export const vezesQueViu = (item) => (item ? 1 + lista(item).length : 0)

export function comRevisao(item, agora = Date.now()) {
  return { ...item, revisoes: ordenar([...lista(item), agora]), atualizadoEm: agora }
}

export function semRevisao(item, ms, agora = Date.now()) {
  const revisoes = lista(item)
  const i = revisoes.lastIndexOf(Number(ms))
  if (i < 0) return item
  revisoes.splice(i, 1)
  return { ...item, revisoes, atualizadoEm: agora }
}

/* o dia corrigido: sem revisões, é a primeira vez; com elas, a mais recente */
export function trocarUltimaVez(item, quando) {
  const revisoes = lista(item)
  if (!revisoes.length) return { ...item, visto: 'hoje', quando: Number(quando) }
  const ordenadas = ordenar(revisoes)
  ordenadas[ordenadas.length - 1] = Number(quando)
  return { ...item, revisoes: ordenar(ordenadas) }
}
