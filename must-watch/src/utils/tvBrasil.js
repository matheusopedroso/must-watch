/* Classificação editorial de TV exclusiva para a experiência brasileira.
 * Não altera o tipo original do TMDB; apenas cria uma camada de descoberta local.
 */

export const TV_FORMATOS_BR = [
  { id: 'serie', rotulo: 'Séries' },
  { id: 'novela', rotulo: 'Novelas' },
  { id: 'dorama', rotulo: 'Doramas' },
  { id: 'anime', rotulo: 'Animes' },
  { id: 'minisserie', rotulo: 'Minisséries' },
]


export const TV_FORMATOS_BR_POR_ID = new Map(TV_FORMATOS_BR.map((item) => [item.id, item]))

export const ehMercadoBrasil = () => true

export function paisesDeOrigem(item) {
  return Array.isArray(item?.origin_country) ? item.origin_country.map(String) : []
}
