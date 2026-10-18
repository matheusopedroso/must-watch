/*
 * "Com dublagem": só os títulos com voz cadastrada no app (indices/obrasDubladas, 1 leitura por
 * aparelho por dia — composables/useObrasDubladas.js). Fica na URL (?dublagem=1), então voltar
 * para a tela reabre filtrado. Usado no Descobrir, na Busca e nas listas, com o ChipDublagem.
 *   const dublagem = useFiltroDublagem()
 *   dublagem.ativo (v-model do chip) · dublagem.filtrar(lista) · dublagem.esperando (índice chegando)
 */
import { computed, watch } from 'vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useObrasDubladas } from '@/composables/useObrasDubladas'

export function useFiltroDublagem() {
  const parametro = useAbaNaUrl({ validas: ['1'], padrao: '', parametro: 'dublagem' })
  const ativo = computed({
    get: () => parametro.value === '1',
    set: (sim) => { parametro.value = sim ? '1' : '' },
  })
  const { dubladas, carregar, tem } = useObrasDubladas()
  watch(ativo, (sim) => { if (sim) carregar() }, { immediate: true })

  // enquanto o índice não chega, a lista filtrada fica vazia: quem usa não diz "nada encontrado" antes da hora
  const esperando = computed(() => ativo.value && !dubladas.value)
  const filtrar = (lista) => (ativo.value ? (lista || []).filter(tem) : lista || [])
  return { ativo, esperando, filtrar }
}
