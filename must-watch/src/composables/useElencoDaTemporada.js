/*
 * O elenco da página da temporada: quem aparece NESTA temporada (busca só ao abrir a aba),
 * com busca por ator ou personagem (24 por vez) e os dubladores filtrados pela temporada.
 *
 *   const elenco = useElencoDaTemporada({ serieId, numero, chave, ativa })   // ativa: a aba Elenco está aberta
 *
 * Trocar de temporada recomeça; resposta da temporada anterior é descartada.
 */
import { computed, ref, watch } from 'vue'
import { elencoDaTemporada } from '@/services/tmdb/series'
import { useDublagensStore } from '@/stores/dublagens'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useFotoDoComplemento } from '@/composables/useFotoDoComplemento'
import { dubladoresDaTemporada } from '@/utils/cartaoCompartilhar'

export function useElencoDaTemporada({ serieId, numero, chave, ativa }) {
  const dublagens = useDublagensStore()

  const elenco = ref(null) // null = ainda não carregou
  const carregandoElenco = ref(false)
  let pedido = 0

  async function carregarElenco() {
    if (elenco.value || carregandoElenco.value) return
    const meu = pedido
    carregandoElenco.value = true
    try {
      const lista = await elencoDaTemporada(serieId.value, numero.value)
      if (meu === pedido) elenco.value = lista
    } catch {
      if (meu === pedido) elenco.value = []
    } finally {
      if (meu === pedido) carregandoElenco.value = false
    }
  }

  // outra temporada: recomeça, inclusive a busca (antes do watch que carrega, logo abaixo)
  watch([serieId, numero], () => {
    pedido++
    elenco.value = null
    carregandoElenco.value = false
    listaElenco.limpar()
  })
  watch([ativa, serieId, numero], () => { if (ativa.value) carregarElenco() }, { immediate: true })

  // busca por ator ou personagem, 24 por vez; o personagem com o nome da dublagem brasileira
  // quando a ficha da série tem (o original continua na busca): utils/personagemDublado.js
  const comNome = computed(() => (elenco.value || []).map((p) => dublagens.comPersonagemDublado(chave.value, p)))
  const listaElenco = useListaPesquisavel(comNome, {
    textoDe: (p) => [p.nome, p.personagem, p.personagemOriginal],
    porPagina: 24,
  })

  const comFotoLocal = useFotoDoComplemento()
  const dubladoresNaTemporada = (pessoa) => dubladoresDaTemporada(dublagens.dubladoresDe(chave.value, pessoa?.id), numero.value)

  return { elenco, carregandoElenco, listaElenco, comFotoLocal, dubladoresNaTemporada, dublagens }
}
