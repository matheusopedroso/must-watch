/*
 * O progresso da pessoa numa série, por temporada e no total — só contam episódios que JÁ
 * foram ao ar (utils/progressoSerie.js). Os números contam até o valor novo ao marcar
 * episódios (microinteração). Nada aqui consulta: os vistos estão no histórico, em memória.
 * faltaProgresso: série começada, "Faltam 14 episódios · ~10h · no seu ritmo, ~5 semanas"
 * (utils/quantoFalta.js) — a linha discreta embaixo do progresso; dicaProgresso, o mesmo por extenso (mouse).
 *
 *   const { temporadas, progressoPorTemporada, progressoSerie, vistosAnimado, pctAnimado, dicaProgresso, faltaProgresso } =
 *     useProgressoDaSerie(midia, chave)
 */
import { computed } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useNumeroAnimado } from '@/composables/useFeedback'
import { progressoPorTemporada as porTemporada, somarProgresso, vistosPorTemporada } from '@/utils/progressoSerie'
import { episodiosDaSerieEm } from '@/utils/historico'
import { quantoFalta, textoFaltaCurto, textoQuantoFalta } from '@/utils/quantoFalta'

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

  // quanto falta (null sem nada visto ou em dia): a linha discreta e, com o ritmo por extenso, a dica do mouse
  const falta = computed(() => {
    const p = progressoSerie.value
    if (midia.value?.tipo !== 'serie' || !p?.vistos) return null
    const mapa = historico.episodiosVistos || {}
    const vistosEm = episodiosDaSerieEm(mapa, chave.value).map((k) => Number(typeof mapa[k] === 'number' ? mapa[k] : mapa[k]?.quando || 0))
    return quantoFalta({ lancados: p.lancados, vistos: p.vistos, duracao: midia.value.duracao, vistosEm })
  })
  const faltaProgresso = computed(() => textoFaltaCurto(falta.value))
  const dicaProgresso = computed(() => {
    const t = textoQuantoFalta(falta.value)
    return [t?.linha, t?.ritmo].filter(Boolean).join(' · ')
  })

  return { temporadas, progressoPorTemporada, progressoSerie, vistosAnimado, pctAnimado, dicaProgresso, faltaProgresso }
}
