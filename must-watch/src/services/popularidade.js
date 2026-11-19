/*
 * O ranking de popularidade dos títulos (utils/popularidade.js), carregado uma vez por sessão do
 * arquivo estático /dados/titulos-populares.json (o mesmo da sugestão da Busca; o navegador guarda
 * em cache). Sem o arquivo (ambiente local, fora do ar): ranking vazio, e as listas ficam como estavam.
 */
import { rankingDosPopulares } from '@/utils/popularidade'

let pedido = null
export function carregarRankingPopular() {
  pedido ||= fetch('/dados/titulos-populares.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((doc) => rankingDosPopulares(doc))
    .catch(() => new Map())
  return pedido
}
