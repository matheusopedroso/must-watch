/*
 * Episódios vistos na página da temporada: o progresso (só contam os já lançados:
 * utils/progressoSerie.js), marcar um episódio (e oferecer os
 * anteriores) e marcar/desmarcar a temporada inteira.
 *
 *   const v = useVistosDaTemporada({ serieId, numero, chave, serie, episodios, temporada })
 */
import { computed, ref } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useNumeroAnimado } from '@/composables/useFeedback'
import { useMarcarAnteriores } from '@/composables/useMarcarAnteriores'
import { lancadosNaTemporada } from '@/utils/progressoSerie'

export function useVistosDaTemporada({ serieId, numero, chave, serie, episodios, temporada }) {
  const historico = useHistoricoStore()
  const ui = useUiStore()
  const oferecerAnteriores = useMarcarAnteriores()

  const vistoEp = (n) => historico.episodioVisto(chave.value, numero.value, n)
  const vistos = computed(() => episodios.value.filter((e) => vistoEp(e.numero)).length)
  const todosVistos = computed(() => episodios.value.length > 0 && vistos.value === episodios.value.length)

  const proximoAqui = computed(() => (serie.value?.proximoEpisodio?.temporada === numero.value ? serie.value.proximoEpisodio : null))
  // só o próximo episódio DESTA temporada limita: numa temporada que ainda não estreou, quem marca
  // episódios vê "2 de 4", e não "nenhum marcado" (a página da série usa a série inteira)
  const lancados = computed(() => lancadosNaTemporada(
    { numero: numero.value, episodios: episodios.value.length || temporada.value?.episodios || 0 },
    proximoAqui.value,
  ))
  const progresso = computed(() => {
    const feitos = Math.min(vistos.value, lancados.value)
    return { vistos: feitos, lancados: lancados.value, pct: lancados.value ? Math.round((feitos / lancados.value) * 100) : 0 }
  })
  // microinteração: número de vistos e % contam até o valor novo
  const vistosAnimado = useNumeroAnimado(() => progresso.value?.vistos || 0)
  const pctAnimado = useNumeroAnimado(() => progresso.value?.pct || 0)

  async function alternarEpisodio(episodio) {
    if (!(await ui.exigirLogin('visto', () => alternarEpisodio(episodio)))) return
    if (!serie.value) return
    const marcado = historico.alternarEpisodio(chave.value, numero.value, episodio.numero, serie.value)
    if (!marcado) { ui.avisar(`Episódio ${episodio.numero} desmarcado`); return }
    // marcou o 5 com o 1 ao 4 em aberto: pergunta se marca os anteriores também
    const marcouAnteriores = await oferecerAnteriores({ serieChave: chave.value, serieId: serieId.value, temporada: numero.value, numero: episodio.numero, serie: serie.value })
    if (!marcouAnteriores) ui.avisar(`Episódio ${episodio.numero} marcado como visto ✓`)
  }

  const processando = ref(false)
  async function alternarTodos() {
    if (!(await ui.exigirLogin('visto', () => alternarTodos()))) return
    if (!serie.value || !episodios.value.length || processando.value) return
    processando.value = true
    try {
      const marcar = !todosVistos.value
      await historico.alternarTemporada(chave.value, numero.value, episodios.value, serie.value, todosVistos.value)
      ui.avisar(marcar ? 'Temporada marcada como vista ✓' : 'Temporada desmarcada')
    } finally {
      processando.value = false
    }
  }

  return {
    vistoEp, vistos, todosVistos, proximoAqui, lancados, progresso, vistosAnimado, pctAnimado,
    alternarEpisodio, alternarTodos, processando,
  }
}
