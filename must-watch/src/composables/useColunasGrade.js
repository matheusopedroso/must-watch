/*
 * Quantos cartões por linha numa grade do app, e o `sizes` das imagens que vem junto.
 * É a mesma conta para toda grade de pôsteres (GradeMidias, os dias do Descobrir…): o tamanho
 * do cartão segue Perfil → Aparência (utils/aparencia.js → DENSIDADES), e o CSS das colunas por
 * largura de tela mora numa classe só (assets/components/_grade-colunas.scss).
 *
 *   const { estilo, sizes } = useColunasGrade()
 *   <div class="grade-colunas" :style="estilo">…</div>
 *
 * Opções (funções, para acompanhar props):
 *   formato        'poster' | 'cena' — no formato cena, o celular em pé mostra 1 por linha
 *   densidadeFixa  ignora Aparência ('grande' | 'padrao' | 'compacto')
 *   minColunas     o mínimo por linha no computador; abaixo dele vale o Padrão
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import { densidadeAplicada, sizesDaGrade } from '@/utils/aparencia'

export function useColunasGrade({ formato = () => 'poster', densidadeFixa = () => null, minColunas = () => 0 } = {}) {
  const config = useConfigStore()
  const densidade = computed(() => {
    const fixa = densidadeFixa()
    const escolhida = densidadeAplicada(fixa ? { densidade: fixa } : config.aparencia)
    const minimo = minColunas()
    const d = minimo && escolhida.colunas < minimo ? densidadeAplicada({ densidade: 'padrao' }) : escolhida
    return formato() === 'cena' ? { ...d, colunasMovel: 1 } : d
  })
  const estilo = computed(() => ({
    '--colunas-xl': densidade.value.colunasXl,
    '--colunas-largo': densidade.value.colunasLargo,
    '--colunas': densidade.value.colunas,
    '--colunas-tablet': densidade.value.colunasTablet,
    '--colunas-movel': densidade.value.colunasMovel,
  }))
  /* o cartão precisa saber quanto da tela ele ocupa para baixar a imagem do tamanho certo */
  const sizes = computed(() => sizesDaGrade(densidade.value))
  return { densidade, estilo, sizes }
}
