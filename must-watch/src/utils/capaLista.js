/*
 * Capa de uma lista.
 *
 * Por padrão é o mosaico: os quatro primeiros pôsteres da lista, como sempre foi. A pessoa
 * pode escolher UM título para ocupar a capa inteira (Listas → abrir a lista → "Capa").
 *
 * O que fica guardado em `lista.capa` é a CHAVE do título, não o caminho do pôster: se o TMDB
 * trocar a arte, a capa acompanha sozinha. E chave que não aponta mais para um título da lista
 * (foi removido, ou o pôster saiu do ar) é simplesmente ignorada — a capa volta ao mosaico em
 * vez de ficar quebrada, sem precisar de limpeza em lugar nenhum.
 *
 * Testes em tests/capa-lista.test.mjs.
 */

export const POSTERS_DO_MOSAICO = 4

/* o título escolhido, se ele ainda está na lista e tem pôster */
export function itemDaCapa(lista) {
  const chave = lista?.capa
  if (!chave) return null
  return (lista.itens || []).find((i) => i?.chave === chave && i.poster) || null
}

export const posterDaCapa = (lista) => itemDaCapa(lista)?.poster || null
export const capaEhAutomatica = (lista) => itemDaCapa(lista) === null

export const postersDoMosaico = (itens) => (itens || [])
  .filter((i) => i?.poster)
  .slice(0, POSTERS_DO_MOSAICO)
  .map((i) => i.poster)

/*
 * Escolher a capa → nova lista. Tocar no título que já é a capa volta ao automático, e chave
 * de título que não está na lista não entra (grava null em vez de uma capa que não existe).
 */
export function definirCapa(lista, chave) {
  if (!lista) return lista
  const existe = chave && (lista.itens || []).some((i) => i?.chave === chave && i.poster)
  const nova = !existe || chave === lista.capa ? null : chave
  if ((lista.capa || null) === nova) return lista
  return { ...lista, capa: nova }
}

/*
 * As `capas` da cópia pública: a escolhida na frente, o mosaico atrás. Assim o cartão de quem
 * recebe o link mostra a capa certa mesmo nas telas que só sabem desenhar o mosaico.
 */
export function capasPublicas(lista, itens = lista?.itens) {
  const escolhido = posterDaCapa(lista)
  const mosaico = postersDoMosaico(itens)
  if (!escolhido) return mosaico
  return [escolhido, ...mosaico.filter((p) => p !== escolhido)].slice(0, POSTERS_DO_MOSAICO)
}
