/*
 * Carrega a página do episódio: o episódio, o resumo da série e onde assistir a série (o
 * TMDB não tem onde assistir por episódio). Tudo em cache: trocar de episódio não repete
 * a série. Resposta que chega depois de trocar de episódio é descartada.
 *
 *   const ep = useEpisodio({ aoCarregar: async (episodio) => {...} })   // depois de cada carga
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { detalhesEpisodio, resumoSerie } from '@/services/tmdb/series'
import { ondeAssistir } from '@/services/tmdb/descoberta'
import { chaveDoEpisodio } from '@/utils/episodio'
import { tipoDoErro } from '@/utils/erroCarregar'

export function useEpisodio({ aoCarregar = async () => {} } = {}) {
  const route = useRoute()

  const serieId = computed(() => Number(route.params.serieId))
  const temporada = computed(() => Number(route.params.temporada))
  const numero = computed(() => Number(route.params.episodio))
  const serieChave = computed(() => (serieId.value ? `serie:${serieId.value}` : null))
  const chaveEpisodio = computed(() => chaveDoEpisodio(serieChave.value, temporada.value, numero.value))

  const episodio = ref(null)
  const serie = ref(null)
  const provedoresSerie = ref(null)
  const erro = ref(false)

  // o card "série" que o histórico, as avaliações e a dublagem usam
  const midiaSerie = computed(() => ({
    id: serieId.value,
    tipo: 'serie',
    chave: serieChave.value,
    titulo: serie.value?.name || 'Série',
  }))

  const aindaE = (id, temp, ep) => serieId.value === id && temporada.value === temp && numero.value === ep

  async function carregar([id, temp, ep]) {
    episodio.value = null
    serie.value = null
    provedoresSerie.value = null
    erro.value = false
    if (!id || !temp || !ep) {
      erro.value = 'nao-existe'
      return
    }
    try {
      const [dadosEpisodio, dadosSerie, provedores] = await Promise.all([
        detalhesEpisodio(id, temp, ep),
        resumoSerie(id),
        ondeAssistir('serie', id),
      ])
      if (!aindaE(id, temp, ep)) return
      episodio.value = dadosEpisodio
      serie.value = dadosSerie
      provedoresSerie.value = provedores
      await aoCarregar(dadosEpisodio)
    } catch (e) {
      if (aindaE(id, temp, ep)) erro.value = tipoDoErro(e)
    }
  }

  watch([serieId, temporada, numero], carregar, { immediate: true })
  // o "Tentar de novo" do aviso de erro (components/ErroCarregar.vue)
  const tentarDeNovo = () => carregar([serieId.value, temporada.value, numero.value])

  return { serieId, temporada, numero, serieChave, chaveEpisodio, episodio, serie, provedoresSerie, erro, midiaSerie, tentarDeNovo }
}
