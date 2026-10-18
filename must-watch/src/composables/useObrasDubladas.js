/*
 * Quais títulos têm voz cadastrada no app (indices/obrasDubladas, utils/vozes.js), uma vez por
 * sessão e no máximo 1 leitura por aparelho por dia (o resto vem da cópia do dia).
 *   useObrasDubladas()   → { dubladas (Set | null), carregar(), tem(midia) }   (filtro do Descobrir)
 *   useSeloDublado(midia) → computed: mostra o selo "Dublado" no pôster?
 * O selo só aparece (e o índice só é baixado) para quem escolheu o foco na dublagem (utils/foco.js).
 */
import { computed, shallowRef, toValue, watch } from 'vue'
import { useConfigStore } from '@/stores/config'
import { focoValido } from '@/utils/foco'
import { temDublagem } from '@/utils/vozes'

const dubladas = shallowRef(null)
let pedido = null

function carregar() {
  if (!pedido) {
    pedido = import('@/services/firebase/indices')
      .then(({ carregarObrasDubladasFirebase }) => carregarObrasDubladasFirebase())
      .then((conjunto) => { dubladas.value = conjunto })
      .catch(() => { pedido = null }) // sem rede: tenta de novo na próxima vez
  }
  return pedido
}

export function useObrasDubladas() {
  return { dubladas, carregar, tem: (midia) => temDublagem(dubladas.value, midia) }
}

export function useSeloDublado(midia) {
  const config = useConfigStore()
  const ativo = computed(() => focoValido(config.foco) === 'dublagem')
  // a primeira vez que um cartão aparece com o foco na dublagem, baixa o índice (os outros esperam o mesmo pedido)
  watch(ativo, (sim) => { if (sim) carregar() }, { immediate: true })
  return computed(() => ativo.value && temDublagem(dubladas.value, toValue(midia)))
}
