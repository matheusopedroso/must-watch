/*
 * Episódios vistos na página da temporada: o progresso (só contam os já lançados:
 * utils/progressoSerie.js), marcar um episódio (e oferecer os
 * anteriores), marcar/desmarcar a temporada inteira e a reação a cada episódio (utils/reacoes.js:
 * logo depois de marcar, o "Como foi?" aparece no episódio por alguns segundos).
 *
 *   const v = useVistosDaTemporada({ serieId, numero, chave, serie, episodios, temporada })
 */
import { computed, ref } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useNumeroAnimado } from '@/composables/useFeedback'
import { useMarcarAnteriores } from '@/composables/useMarcarAnteriores'
import { lancadosNaTemporada } from '@/utils/progressoSerie'
import { dadosDaReacao, resumoDasReacoes } from '@/utils/reacoes'
import { chaveEpisodio } from '@/utils/historico'

const TEMPO_PARA_REAGIR_MS = 8000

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

  /* ── reações ── */
  const reagindo = ref(null) // o episódio que acabou de ser marcado: o "Como foi?" aparece nele
  let timerReagir = null
  const abrirReacao = (n) => {
    reagindo.value = n
    clearTimeout(timerReagir)
    timerReagir = setTimeout(() => { if (reagindo.value === n) reagindo.value = null }, TEMPO_PARA_REAGIR_MS)
  }
  const reacaoEp = (n) => dadosDaReacao(historico.reacaoDoEpisodio(chave.value, numero.value, n))
  function reagir(episodio, id) {
    historico.reagirEpisodio(chave.value, numero.value, episodio.numero, id, serie.value)
    clearTimeout(timerReagir)
    timerReagir = setTimeout(() => { reagindo.value = null }, 1200) // mostra a escolha e fecha
  }
  // as reações da temporada ("😍 3 · 😱 1"), da mais escolhida para a menos
  const reacoesDaTemporada = computed(() => resumoDasReacoes(historico.reacoes, chaveEpisodio(chave.value, numero.value, '')))

  async function alternarEpisodio(episodio) {
    if (!(await ui.exigirLogin('visto', () => alternarEpisodio(episodio)))) return
    if (!serie.value) return
    const marcado = historico.alternarEpisodio(chave.value, numero.value, episodio.numero, serie.value)
    if (!marcado) { if (reagindo.value === episodio.numero) reagindo.value = null; ui.avisar(`Episódio ${episodio.numero} desmarcado`); return }
    abrirReacao(episodio.numero)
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
    reagindo, reacaoEp, reagir, reacoesDaTemporada,
  }
}
