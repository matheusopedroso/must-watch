/*
 * Dublagem na página do episódio: os dubladores vêm do cadastro da SÉRIE, filtrados pela
 * temporada (quem tem temporadas marcadas só aparece nas dele). O admin edita por ator.
 *
 *   const dub = useDublagemDoEpisodio({ serieChave, temporada, serieDublagem })
 *     serieDublagem: computed com a série no formato do cadastro (utils/episodio.js)
 */
import { computed, ref, watch } from 'vue'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { dubladoresDaTemporada } from '@/utils/cartaoCompartilhar'

export function useDublagemDoEpisodio({ serieChave, temporada, serieDublagem }) {
  const conta = useContaStore()
  const dublagens = useDublagensStore()
  const ui = useUiStore()

  const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
  const atorVendo = ref(null)    // modal: dubladores de um ator
  const atorDublagem = ref(null) // modal do admin: editar os dubladores de um ator

  watch(serieChave, (c) => { if (c) dublagens.carregar(c) }, { immediate: true })

  const dubladoresNoEpisodio = (pessoa) => dubladoresDaTemporada(dublagens.dubladoresDe(serieChave.value, pessoa?.id), temporada.value)

  async function salvarDubladores(lista) {
    const ator = atorDublagem.value
    if (!ator || !serieChave.value) return
    const ok = await dublagens.definir(serieChave.value, ator, lista, serieDublagem.value)
    ui.avisar(ok ? (lista.length ? 'Dubladores salvos ✓' : 'Dubladores removidos') : 'Não foi possível salvar')
    atorDublagem.value = null
  }

  return { ehAdmin, atorVendo, atorDublagem, dubladoresNoEpisodio, salvarDubladores, dublagens }
}
