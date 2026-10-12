/*
 * O elenco da página do episódio: abas (principais, convidados, extras — só as que têm
 * gente), 12 por vez, e a foto do complemento local para quem vem sem foto do TMDB.
 *
 *   const elenco = useElencoDoEpisodio(episodio)
 *   elenco.recomecar(dadosDoEpisodio)   // episódio novo: abre na primeira aba com gente
 */
import { computed, ref, watch } from 'vue'
import { usePessoasStore } from '@/stores/pessoas'
import { ELENCO_POR_PAGINA, abaInicialDoElenco, abasDoElenco, gruposDoElenco } from '@/utils/episodio'

export function useElencoDoEpisodio(episodio) {
  const pessoasStore = usePessoasStore()

  const abaElenco = ref('principais')
  const quantidadeVisivel = ref(ELENCO_POR_PAGINA)

  const gruposElenco = computed(() => gruposDoElenco(episodio.value))
  const ABAS_ELENCO = computed(() => abasDoElenco(gruposElenco.value))
  const elencoAtual = computed(() => gruposElenco.value[abaElenco.value] || [])
  const elencoVisivel = computed(() => elencoAtual.value.slice(0, quantidadeVisivel.value))
  const podeCarregarMais = computed(() => quantidadeVisivel.value < elencoAtual.value.length)
  const quantidadeRestante = computed(() =>
    Math.min(ELENCO_POR_PAGINA, Math.max(0, elencoAtual.value.length - quantidadeVisivel.value)))

  const carregarMais = () => { quantidadeVisivel.value += ELENCO_POR_PAGINA }
  // trocar de categoria recomeça a paginação
  watch(abaElenco, () => { quantidadeVisivel.value = ELENCO_POR_PAGINA })

  function recomecar(dados) {
    abaElenco.value = abaInicialDoElenco(dados)
    quantidadeVisivel.value = ELENCO_POR_PAGINA
  }

  // fotos do complemento local de quem está na tela (um lote por página)
  watch(elencoVisivel, (lista) => {
    const ids = (lista || []).map((p) => p.id).filter(Boolean)
    if (ids.length) pessoasStore.carregarVarios(ids)
  }, { immediate: true })
  // quem vem sem foto do TMDB usa a do complemento local
  const comFotoLocal = (p) => {
    const foto = pessoasStore.fotoFinal(p.id, p.foto)
    return foto === p.foto ? p : { ...p, foto }
  }

  return {
    abaElenco, gruposElenco, ABAS_ELENCO, elencoAtual, elencoVisivel, podeCarregarMais, quantidadeRestante,
    carregarMais, recomecar, comFotoLocal,
  }
}
