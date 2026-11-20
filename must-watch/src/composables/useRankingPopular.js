/*
 * O ranking de popularidade dos títulos (utils/popularidade.js) numa tela: começa vazio (a lista
 * fica na ordem de antes) e, quando o arquivo chega (/dados/titulos-populares.json, ~100 KB, uma vez
 * por dia no aparelho; services/popularidade.js), a ordem passa a ser a dos mais populares.
 *   const ranking = useRankingPopular()     // shallowRef(Map | null)
 */
import { shallowRef } from 'vue'
import { carregarRankingPopular } from '@/services/popularidade'

export function useRankingPopular() {
  const ranking = shallowRef(null)
  carregarRankingPopular().then((r) => { ranking.value = r }).catch(() => {})
  return ranking
}
