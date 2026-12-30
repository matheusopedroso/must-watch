/*
 * O período dos nomes antigos dos estúdios para as abas da ficha ("Tecnisom (hoje Delart) · 1971–1984").
 * A lista de estúdios (1 leitura, guardada no aparelho por 1 dia) só é carregada quando a ficha tem uma
 * versão com o nome da época e sem o ano, o que é raro: as outras páginas não leem nada a mais.
 * Só para quem tem acesso (as regras abrem indices/estudios só para temAcesso): o visitante cairia na
 * leitura da coleção estudios/ inteira (~250 leituras) e fica só com "Tecnisom (hoje Delart)".
 * Uso: const epocas = useEpocasDosEstudios(() => ficha?.versoes); versoesParaExibir(v, e, { epocas: epocas.value })
 */
import { computed, toValue, watch } from 'vue'
import { useEstudiosStore } from '@/stores/estudios'
import { useContaStore } from '@/stores/conta'

export function useEpocasDosEstudios(versoes) {
  const estudios = useEstudiosStore()
  const conta = useContaStore()
  const precisa = computed(() => Boolean(conta.usuario?.acesso) && (toValue(versoes) || []).some((v) => v?.creditado && !v?.ano))
  watch(precisa, (sim) => { if (sim) estudios.carregar() }, { immediate: true })
  return computed(() => (precisa.value ? estudios.epocas || {} : {}))
}
