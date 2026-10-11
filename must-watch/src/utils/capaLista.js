/*
 * Capa de uma lista.
 *
 * Por padrão é o mosaico: os quatro primeiros pôsteres da lista, como sempre foi. A pessoa
 * pode escolher UM título para ocupar a capa inteira (Listas → abrir a lista → "Capa").
 *
 * Ficam guardados dois campos:
 *   capa      a CHAVE do título escolhido. Chave que não aponta mais para um título da lista
 *             (foi removido) é ignorada — a capa volta ao mosaico em vez de ficar quebrada,
 *             sem precisar de limpeza em lugar nenhum.
 *   capaArte  o pôster SEM O NOME da obra, se o TMDB tiver um (services/tmdb/relacionados.js).
 *             É o mesmo tipo de arte limpa que o carrossel da Início usa. Fica gravado junto
 *             porque a tela de Listas não pode depender de consulta para desenhar as capas:
 *             a escolha é feita uma vez, no modal, e a partir daí a capa é instantânea.
 *             Sem arte limpa, vale o pôster normal do item — nunca fica buraco.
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

/* a arte limpa escolhida vence o pôster normal, mas só enquanto a capa ainda aponta para um
   título da lista: assim tirar o título também aposenta a arte dele */
export const posterDaCapa = (lista) =>
  (itemDaCapa(lista) ? lista.capaArte || itemDaCapa(lista).poster : null)

export const capaEhAutomatica = (lista) => itemDaCapa(lista) === null

export const postersDoMosaico = (itens) => (itens || [])
  .filter((i) => i?.poster)
  .slice(0, POSTERS_DO_MOSAICO)
  .map((i) => i.poster)

/*
 * Escolher a capa → nova lista. Tocar no título que já é a capa volta ao automático, e chave
 * de título que não está na lista não entra (grava null em vez de uma capa que não existe).
 * `arte` é o pôster sem o nome da obra; sem ele, a capa usa o pôster normal do item.
 */
export function definirCapa(lista, chave, arte = null) {
  if (!lista) return lista
  const existe = chave && (lista.itens || []).some((i) => i?.chave === chave && i.poster)
  const nova = !existe || chave === lista.capa ? null : chave
  const novaArte = nova ? arte || null : null
  if ((lista.capa || null) === nova && (lista.capaArte || null) === novaArte) return lista
  return { ...lista, capa: nova, capaArte: novaArte }
}

/*
 * Completar a arte limpa DEPOIS de a capa já estar escolhida — é o que o modal faz quando a
 * consulta ao TMDB volta. Não pode passar por `definirCapa`, que entende "a mesma chave de
 * novo" como "voltar ao automático"; e só vale se a capa ainda for aquela, porque a pessoa
 * pode ter trocado de ideia enquanto a resposta vinha.
 */
export function completarArteDaCapa(lista, chave, arte) {
  if (!lista || !arte || !chave || lista.capa !== chave || lista.capaArte === arte) return lista
  return { ...lista, capaArte: arte }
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
