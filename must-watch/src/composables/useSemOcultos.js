/*
 * Tira da lista o que a pessoa escondeu em "Não me mostre" (utils/naoMostrar.js).
 *
 *   const visiveis = useSemOcultos(() => props.midias)
 *
 * Fica aqui, e não dentro do cartão, porque um cartão que some sozinho deixaria buraco na
 * grade: quem monta a lista é que precisa não receber o item. Custo zero de rede — a lista
 * já está na mão, isto é só um filter.
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import { semOcultos } from '@/utils/naoMostrar'

export function useSemOcultos(obterLista) {
  const config = useConfigStore()
  return computed(() => semOcultos(obterLista() || [], config.naoMostrar))
}
