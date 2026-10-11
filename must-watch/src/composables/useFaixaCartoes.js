/*
 * Uma faixa (ou grade) feita de <CartaoMidia>, com as duas escolhas da pessoa já aplicadas:
 *
 *   "Não me mostre"  — o que ela escondeu nem vira cartão
 *   Formato do cartão — pôster 2:3 ou cena 16:9, decidido para a LISTA INTEIRA
 *
 * O formato ser da lista e não de cada cartão é o ponto. Antes, cada cartão decidia sozinho
 * ("tenho cena? então 16:9"), e bastava um título sem cena para a linha inteira ficar com a
 * altura de um pôster — os cartões deitados sobravam com um buraco embaixo. A faixa de títulos
 * da Início (useFaixaMidias.js) já fazia certo; estas aqui tinham ficado de fora.
 *
 *   const { visiveis, formato, medidas } = useFaixaCartoes(() => lista.value)
 *
 * `medidas` traz as larguras do trilho e o `sizes` daquele formato (utils/faixa.js).
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useSemOcultos } from '@/composables/useSemOcultos'
import { formatoDosCartoes, medidasDaFaixa } from '@/utils/faixa'

export function useFaixaCartoes(obterLista) {
  const config = useConfigStore()
  const visiveis = useSemOcultos(obterLista)
  const formato = computed(() => formatoDosCartoes(visiveis.value, config.aparencia))
  const medidas = computed(() => medidasDaFaixa(formato.value))
  return { visiveis, formato, medidas }
}
