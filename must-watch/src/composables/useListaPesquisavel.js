/*
 * Lista com busca e "Carregar mais" (abas de dublagem da página da pessoa).
 * O texto de busca de cada item é normalizado uma vez por mudança da lista,
 * não a cada tecla. A busca ignora acentos e maiúsculas.
 *
 *   const { busca, filtrados, visiveis, restantes, carregarMais, voltarAoInicio, limpar } =
 *     useListaPesquisavel(itens, { textoDe: (item) => [item.nome, ...], filtro: (item) => bool })
 */
import { computed, ref, watch } from 'vue'

export const normalizarBusca = (valor) => String(valor || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().trim()

export function useListaPesquisavel(itens, { textoDe, filtro = null, porPagina = 20 } = {}) {
  const busca = ref('')
  const quantidade = ref(porPagina)

  const indexados = computed(() => itens.value.map((item) => ({
    item,
    texto: normalizarBusca([textoDe(item)].flat().filter(Boolean).join(' ')),
  })))

  const filtrados = computed(() => {
    const termo = normalizarBusca(busca.value)
    return indexados.value
      .filter(({ item, texto }) => (!filtro || filtro(item)) && (!termo || texto.includes(termo)))
      .map(({ item }) => item)
  })
  const visiveis = computed(() => filtrados.value.slice(0, quantidade.value))
  const restantes = computed(() => Math.max(0, Math.min(porPagina, filtrados.value.length - quantidade.value)))

  const carregarMais = () => { quantidade.value += porPagina }
  const voltarAoInicio = () => { quantidade.value = porPagina } // ex.: mudou um filtro de fora
  const limpar = () => { busca.value = ''; voltarAoInicio() }

  // nova busca volta para a primeira página
  watch(busca, voltarAoInicio)

  return { busca, filtrados, visiveis, restantes, carregarMais, voltarAoInicio, limpar }
}
