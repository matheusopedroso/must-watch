/*
 * O formato dos cartões de uma tela com grade (Pôster | Cena ao lado do Ordenar): lido e gravado
 * nas preferências da conta (config.aparencia.formatos, utils/aparencia.js → formatoDaTela), o
 * mesmo documento que já é salvo — nenhuma gravação a mais. Sem escolha, vale o de Aparência.
 *
 *   const formato = useFormatoDaTela('biblioteca')   // ref: v-model no SeletorFormato
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import { comFormatoDaTela, formatoDaTela } from '@/utils/aparencia'

export function useFormatoDaTela(tela) {
  const config = useConfigStore()
  return computed({
    get: () => formatoDaTela(config.aparencia, tela),
    set: (formato) => { config.aparencia = comFormatoDaTela(config.aparencia, tela, formato) },
  })
}
