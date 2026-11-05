/*
 * Carrega a página da temporada: os detalhes da série (sem notas: aqui não aparecem) e os
 * episódios desta temporada. Resposta que chega depois de trocar de temporada é descartada.
 *
 *   const t = useTemporada({ aoCarregar: (serie) => {...} })   // depois de cada carga
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { detalhes as buscarDetalhes } from '@/services/tmdb/detalhes'
import { episodiosDaTemporada } from '@/services/tmdb/series'
import { temporadasParaAcompanhar } from '@/utils/inicio'
import { tipoDoErro } from '@/utils/erroCarregar'

export function useTemporada({ aoCarregar = () => {} } = {}) {
  const route = useRoute()

  const serieId = computed(() => Number(route.params.serieId))
  const numero = computed(() => Number(route.params.temporada))

  const serie = ref(null)
  const episodios = ref([])
  const carregando = ref(true)
  const erro = ref(false)

  const chave = computed(() => serie.value?.chave || (serieId.value ? `serie:${serieId.value}` : null))
  const temporada = computed(() => serie.value?.temporadasDetalhes?.find((t) => t.numero === numero.value) || null)
  const tituloTemporada = computed(() => temporada.value?.nome || `Temporada ${numero.value}`)
  // temporada que ainda não estreou (ou está no ar): dá para acompanhar só ela ("Suas estreias", na Início)
  const podeAcompanhar = computed(() => temporadasParaAcompanhar(serie.value).some((t) => t.numero === numero.value))

  async function carregar([id, n]) {
    carregando.value = true
    erro.value = false
    episodios.value = []
    try {
      const [dados, eps] = await Promise.all([
        buscarDetalhes('serie', id, { comNotas: false }),
        episodiosDaTemporada(id, n),
      ])
      if (id !== serieId.value || n !== numero.value) return
      serie.value = dados
      episodios.value = eps
      aoCarregar(dados)
    } catch (e) {
      if (id === serieId.value && n === numero.value) erro.value = tipoDoErro(e)
    } finally {
      carregando.value = false
    }
  }

  watch([serieId, numero], carregar, { immediate: true })
  // o "Tentar de novo" do aviso de erro (components/ErroCarregar.vue)
  const tentarDeNovo = () => carregar([serieId.value, numero.value])

  return { serieId, numero, serie, episodios, carregando, erro, chave, temporada, tituloTemporada, podeAcompanhar, tentarDeNovo }
}
