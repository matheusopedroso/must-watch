/*
 * O progresso da pessoa numa série, por temporada e no total — só contam episódios que JÁ
 * foram ao ar (utils/progressoSerie.js). Os números contam até o valor novo ao marcar
 * episódios (microinteração). Nada aqui consulta: os vistos estão no histórico, em memória.
 *
 *   const { temporadas, progressoPorTemporada, progressoSerie, vistosAnimado, pctAnimado } =
 *     useProgressoDaSerie(midia, chave)
 */
import { computed } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useNumeroAnimado } from '@/composables/useFeedback'
import { progressoPorTemporada as porTemporada, somarProgresso, vistosPorTemporada } from '@/utils/progressoSerie'

export function useProgressoDaSerie(midia, chave) {
  const historico = useHistoricoStore()

  const temporadas = computed(() => midia.value?.temporadasDetalhes ?? [])
  const progressoPorTemporada = computed(() => porTemporada(
    temporadas.value,
    vistosPorTemporada(historico.episodiosVistos, chave.value),
    midia.value?.proximoEpisodio,
  ))
  const progressoSerie = computed(() => somarProgresso(progressoPorTemporada.value))

  const vistosAnimado = useNumeroAnimado(() => progressoSerie.value?.vistos || 0)
  const pctAnimado = useNumeroAnimado(() => progressoSerie.value?.pct || 0)

  return { temporadas, progressoPorTemporada, progressoSerie, vistosAnimado, pctAnimado }
}
