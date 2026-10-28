/*
 * Lista com busca e "Carregar mais" (Dubladores, Estúdios, página do estúdio e da pessoa, Vozes
 * seguidas, Redublagens, elenco da temporada…). O texto de busca de cada item é normalizado uma vez
 * por mudança da lista, não a cada tecla. A busca ignora acentos e maiúsculas e:
 *   - cada palavra digitada precisa aparecer, em qualquer ordem ("bez wen" acha Wendel Bezerra)
 *   - sem nenhum resultado, tenta parecidos: erro de digitação e começo de palavra ("Wendel Bezera",
 *     "Gulherme"; utils/buscaNomes.js, a mesma da Busca, carregada só nessa hora). `aproximado`
 *     diz quando a lista mostrada veio daí.
 *
 *   const { busca, filtrados, visiveis, restantes, aproximado, carregarMais, voltarAoInicio, limpar } =
 *     useListaPesquisavel(itens, { textoDe: (item) => [item.nome, ...], filtro: (item) => bool })
 *
 * Com busca, dá para ainda (Dubladores, busca por personagem):
 *   incluir(item) → bool                  entra mesmo sem o texto bater (ex.: dubla o personagem buscado)
 *   prioridade(item, palavras) → número    menor vem antes; empate mantém a ordem da lista
 */
import { computed, ref, shallowRef, watch } from 'vue'

export const normalizarBusca = (valor) => String(valor || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().trim()

// palavras curtas demais não entram nos parecidos (uma letra errada em "ana" vira qualquer coisa)
const MINIMO_PARECIDOS = 4

export function useListaPesquisavel(itens, { textoDe, filtro = null, porPagina = 20, incluir = null, prioridade = null } = {}) {
  const busca = ref('')
  const quantidade = ref(porPagina)

  const indexados = computed(() => itens.value.map((item, i) => ({
    i,
    item,
    texto: normalizarBusca([textoDe(item)].flat().filter(Boolean).join(' ')),
  })))

  // todas as palavras, em qualquer ordem
  const exatos = computed(() => {
    const palavras = normalizarBusca(busca.value).split(/\s+/).filter(Boolean)
    const comBusca = palavras.length > 0
    const lista = indexados.value
      .filter(({ item, texto }) => (!filtro || filtro(item))
        && (palavras.every((p) => texto.includes(p)) || (comBusca && incluir && incluir(item))))
      .map(({ item }) => item)
    if (!comBusca || !prioridade) return lista
    return lista
      .map((item, i) => [prioridade(item, palavras), i, item])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map((x) => x[2])
  })

  // parecidos: só quando a busca exata não acha nada (o índice é montado na primeira vez e
  // refeito quando a lista muda)
  const parecidos = shallowRef([])
  let indice = null
  let indiceDe = null
  let rodada = 0
  watch([busca, exatos], async ([texto, achados]) => {
    const minha = ++rodada
    const termo = normalizarBusca(texto)
    if (achados.length || termo.replace(/\s/g, '').length < MINIMO_PARECIDOS) {
      parecidos.value = []
      return
    }
    const { criarBuscaDeNomes, buscarNomes } = await import('@/utils/buscaNomes')
    if (indiceDe !== indexados.value) {
      indice = criarBuscaDeNomes(indexados.value.map(({ i, texto: t }) => ({ id: String(i), nome: t })))
      indiceDe = indexados.value
    }
    if (minha !== rodada) return
    const porIndice = indexados.value
    parecidos.value = buscarNomes(indice, termo, 200)
      .map((r) => porIndice[Number(r.id)]?.item)
      .filter((item) => item && (!filtro || filtro(item)))
  })

  const aproximado = computed(() => !exatos.value.length && parecidos.value.length > 0)
  const filtrados = computed(() => (aproximado.value ? parecidos.value : exatos.value))
  const visiveis = computed(() => filtrados.value.slice(0, quantidade.value))
  const restantes = computed(() => Math.max(0, Math.min(porPagina, filtrados.value.length - quantidade.value)))

  const carregarMais = () => { quantidade.value += porPagina }
  const voltarAoInicio = () => { quantidade.value = porPagina } // ex.: mudou um filtro de fora
  const limpar = () => { busca.value = ''; voltarAoInicio() }

  // nova busca volta para a primeira página
  watch(busca, voltarAoInicio)

  return { busca, filtrados, visiveis, restantes, aproximado, carregarMais, voltarAoInicio, limpar }
}
