/*
 * "Nos meus streamings" (ou "Em streaming", para quem não escolheu os seus em Ajustes): só os
 * títulos que dá para ver numa assinatura, grátis ou com anúncios (utils/provedores.js →
 * estaNosStreamings). Fica na URL (?streaming=1), como o "Com dublagem".
 * O onde assistir de cada título é uma consulta ao TMDB (em cache), feita SÓ quando o filtro liga.
 *
 *   const streaming = useFiltroStreaming(() => titulos.value)
 *   streaming.ativo (v-model do chip) · streaming.filtrar(lista) · streaming.esperando · streaming.rotulo
 */
import { computed, ref, toValue, watch } from 'vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useOndeDasEscolhas } from '@/composables/useOndeDasEscolhas'
import { useConfigStore } from '@/stores/config'
import { estaNosStreamings } from '@/utils/provedores'

export function useFiltroStreaming(obterLista) {
  const config = useConfigStore()
  const parametro = useAbaNaUrl({ validas: ['1'], padrao: '', parametro: 'streaming' })
  const ativo = computed({
    get: () => parametro.value === '1',
    set: (sim) => { parametro.value = sim ? '1' : '' },
  })
  const { onde, carregarOnde } = useOndeDasEscolhas()
  const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))

  const carregando = ref(false)
  watch([ativo, () => (toValue(obterLista) || []).map((m) => m.chave).join()], async ([sim]) => {
    if (!sim) return
    carregando.value = true
    await carregarOnde(toValue(obterLista) || []).catch(() => {})
    carregando.value = false
  }, { immediate: true })

  // enquanto o onde assistir chega, quem usa não diz "nada encontrado" antes da hora
  const esperando = computed(() => ativo.value && carregando.value)
  const filtrar = (lista) => (ativo.value ? (lista || []).filter((m) => estaNosStreamings(onde.value[m.chave], meus.value)) : lista || [])
  const rotulo = computed(() => (meus.value.size ? 'Nos meus streamings' : 'Em streaming'))
  return { ativo, esperando, filtrar, rotulo }
}
