// O ranking de popularidade e o índice das dubladas de mentira (Para conferir → "Mais populares no Brasil").
import { rankingDosPopulares } from '../../src/utils/popularidade.js'

export async function carregarRankingPopular() {
  const titulos = Array.from({ length: 130 }, (_, i) => ['f', 900000 + i])
  titulos[39] = ['f', 490132] // Green Book: O Guia → nº 40
  titulos[119] = ['s', 39793] // Chame a Parteira → nº 120
  return rankingDosPopulares({ titulos })
}
