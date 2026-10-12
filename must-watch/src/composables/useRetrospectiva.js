/*
 * A Retrospectiva de um período (o mês atual ou um ano, guardado na URL: ?p=2025): o resumo
 * do histórico (utils/retrospectiva.js) e "a voz que mais te acompanhou" (useVozesDoHistorico).
 * Tudo calculado no aparelho; a única leitura é a do índice de vozes, uma vez por dia.
 */
import { computed } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useConfigStore } from '@/stores/config'
import { usePlano } from '@/composables/usePlano'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useVozesDoHistorico } from '@/composables/useVozesDoHistorico'
import { dataAssistido, periodosDisponiveis, resumoDoPeriodo } from '@/utils/retrospectiva'
import { topVozes } from '@/utils/vozes'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { dadosDaRetrospectiva } from '@/utils/cartaoRetrospectiva'

const MAX_VOZES = 5
const MAX_TITULOS_DA_VOZ = 8

export function useRetrospectiva() {
  const historico = useHistoricoStore()

  const periodos = computed(() => periodosDisponiveis(historico.itens, historico.episodiosVistos))
  const id = useAbaNaUrl({ validas: null, padrao: () => String(new Date().getFullYear()), parametro: 'p' })
  const periodo = computed(() => periodos.value.find((p) => p.id === id.value) || periodos.value[1])
  const resumo = computed(() => resumoDoPeriodo({ itens: historico.itens, episodios: historico.episodiosVistos }, periodo.value))

  /* tudo o que já foi assistido com data (de qualquer período): é isso que se cruza com as vozes */
  const chavesAssistidas = computed(() => [
    ...historico.itens.filter((i) => dataAssistido(i)).map((i) => i.chave),
    ...Object.keys(historico.episodiosVistos).map((c) => c.split(':s')[0]),
  ])
  const vozes = useVozesDoHistorico(chavesAssistidas)

  const porChave = computed(() => new Map(historico.itens.map((i) => [i.chave, i])))
  const topo = computed(() => topVozes(vozes.porDublador.value, resumo.value.chaves, {
    limite: Infinity,
    totalGeral: (idDublador) => Number(vozes.dublador(idDublador)?.obras || 0),
  })
    .map((v) => ({ ...v, pessoa: vozes.dublador(v.id) }))
    .filter((v) => v.pessoa) // desativado ou fora da lista: não aparece
    .slice(0, MAX_VOZES)
    .map((v) => ({
      ...v,
      titulos: v.chaves.map((c) => porChave.value.get(c)).filter(Boolean).slice(0, MAX_TITULOS_DA_VOZ),
    })))

  /* o cartão de compartilhar: na cor de destaque da pessoa e com o nome do perfil, como os outros */
  const config = useConfigStore()
  const plano = usePlano()
  const cor = computed(() => corDoDestaque(destaqueAplicado(config.aparencia, plano.plano.value)))
  const dadosDoCartao = computed(() => dadosDaRetrospectiva({
    periodo: periodo.value, resumo: resumo.value, voz: topo.value[0], perfil: config.perfil, cor: cor.value,
  }))

  return { id, periodos, periodo, resumo, topo, estadoVozes: vozes.estado, dadosDoCartao }
}
