/*
 * Os títulos de uma seção de títulos das páginas especiais (utils/especiais.js): os escolhidos à
 * mão primeiro (nada vai à rede) e, completando, os da parte automática (o discover do TMDB,
 * services/especiais.js, em cache). "Só dublados" filtra a automática pelo índice de obras com
 * dublagem (1 leitura por dia, a mesma do app); os que o admin tirou (regra.excluir) não entram.
 * Quem usa: components/especial/SecaoEspecial.vue (a página) e FaixaEspecialInicio.vue (a Início).
 *
 *   const { midias, esperando } = useTitulosDaSecao(() => props.secao, { maximo: () => 20 })
 */
import { computed, ref, toValue, watch } from 'vue'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { MAXIMO_DA_SECAO, carregarSecaoDaRegra } from '@/services/especiais'
import { juntarDaSecao, regraTemFiltro } from '@/utils/especiais'

export function useTitulosDaSecao(obterSecao, { maximo = MAXIMO_DA_SECAO } = {}) {
  const { dubladas, carregar: carregarDubladas, tem: temDublagem } = useObrasDubladas()
  const secao = computed(() => toValue(obterSecao) || {})

  const comRegra = computed(() => secao.value.tipo !== 'vozes' && regraTemFiltro(secao.value.regra))
  const daRegra = ref([])
  const carregando = ref(comRegra.value)
  let rodada = 0
  async function carregar() {
    const minha = ++rodada
    if (!comRegra.value) { daRegra.value = []; carregando.value = false; return }
    carregando.value = true
    const lista = await carregarSecaoDaRegra(secao.value.regra).catch(() => [])
    if (minha !== rodada) return
    daRegra.value = lista
    carregando.value = false
  }
  // só o que muda a consulta (tirar um título não busca de novo)
  watch(() => {
    const { excluir: _fora, ...resto } = secao.value.regra || {}
    return comRegra.value ? JSON.stringify(resto) : ''
  }, carregar, { immediate: true })

  const soDublados = computed(() => comRegra.value && Boolean(secao.value.regra?.soDublados))
  watch(soDublados, (sim) => { if (sim) carregarDubladas() }, { immediate: true })

  const automaticos = computed(() => {
    if (!soDublados.value) return daRegra.value
    return dubladas.value ? daRegra.value.filter(temDublagem) : []
  })
  const midias = computed(() => juntarDaSecao(secao.value.titulos || [], automaticos.value, toValue(maximo), secao.value.regra?.excluir || []))
  const esperando = computed(() => carregando.value || (soDublados.value && !dubladas.value))

  return { midias, esperando }
}
