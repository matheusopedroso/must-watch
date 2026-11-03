/*
 * Os filtros e a ordem de uma página especial (components/especial/FiltrosEspecial.vue), todos na
 * URL — voltar para a página ou mandar o link reabre igual:
 *   ?status=     o seu status (visto, vendo, guardado…), com a contagem (utils/statusTitulo.js)
 *   ?dublagem=1  só os com dublagem cadastrada (1 leitura por dia: o índice de obras dubladas)
 *   ?streaming=1 só os que estão nos seus streamings (TMDB, só ao ligar)
 *   ?ordem=      a do especial (padrão), ano ou nome (utils/ordenarLista.js → ORDENS_ESPECIAL)
 * Valem para todas as seções de títulos da página (faixas e grades): cada uma passa os seus por
 * `aplicar`. Os números do status contam os títulos da página inteira.
 *
 *   const filtros = useFiltrosDoEspecial(() => titulosDaPagina.value)
 *   provide(CHAVE_FILTROS, filtros)   // a barra (FiltrosEspecial.vue) pega daí
 */
import { computed, reactive } from 'vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useFiltroDublagem } from '@/composables/useFiltroDublagem'
import { useFiltroStreaming } from '@/composables/useFiltroStreaming'
import { useStatusDosTitulos } from '@/composables/useStatusDosTitulos'
import { IDS_STATUS, filtrarPorStatus, opcoesDeStatus } from '@/utils/statusTitulo'
import { ORDENS_ESPECIAL, infoDaOrdem, ordenarItens } from '@/utils/ordenarLista'

export const CHAVE_FILTROS = Symbol('filtrosDoEspecial')

export function useFiltrosDoEspecial(obterTitulos) {
  const titulos = computed(() => obterTitulos() || [])
  const { statusDe, contagem } = useStatusDosTitulos(() => titulos.value)
  const status = useAbaNaUrl({ validas: ['todos', ...IDS_STATUS], padrao: 'todos', parametro: 'status' })
  const opcoesStatus = computed(() => opcoesDeStatus(contagem.value, titulos.value.length, status.value))
  const dublagem = reactive(useFiltroDublagem())
  const streaming = reactive(useFiltroStreaming(() => titulos.value))
  const ordem = useAbaNaUrl({ validas: ORDENS_ESPECIAL.map((o) => o.id), padrao: ORDENS_ESPECIAL[0].id, parametro: 'ordem' })
  const infoOrdem = computed(() => infoDaOrdem(ordem.value, ORDENS_ESPECIAL))

  const algumFiltro = computed(() => status.value !== 'todos' || dublagem.ativo || streaming.ativo)
  const esperando = computed(() => dublagem.esperando || streaming.esperando)
  const aplicar = (lista) => streaming.filtrar(dublagem.filtrar(filtrarPorStatus(ordenarItens(lista, ordem.value, ORDENS_ESPECIAL), status.value, statusDe)))
  function limpar() {
    status.value = 'todos'
    dublagem.ativo = false
    streaming.ativo = false
  }

  return { status, opcoesStatus, dublagem, streaming, ordem, infoOrdem, algumFiltro, esperando, aplicar, limpar }
}
