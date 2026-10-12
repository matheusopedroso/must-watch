/*
 * As ações de um cartão do "Continuar assistindo": abrir, e o menu "⋮" (visto, já assisti,
 * pausar, remover). Cada ação mexe numa store, e a fila (useFilaContinuar.js) se refaz sozinha.
 * As opções do menu e o destino de cada cartão são regra pura: utils/cartaoContinuar.js.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useHistoricoStore } from '@/stores/historico'
import { useContinuarStore } from '@/stores/continuar'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { destinoDoCartao, opcoesDoCartao } from '@/utils/cartaoContinuar'

export function useAcoesContinuar() {
  const router = useRouter()
  const historico = useHistoricoStore()
  const continuarStore = useContinuarStore()
  const acompanhamento = useAcompanhamentoStore()
  const ui = useUiStore()

  /*
   * Série com próximo episódio abre a página do EPISÓDIO (a temporada e o resumo já estão em
   * cache; o episódio faz 1 consulta). O resto abre a página do título.
   */
  const continuar = (item) => router.push(destinoDoCartao(item))

  const itemMenu = ref(null) // cartão com o "⋮" aberto
  const opcoesMenu = computed(() => opcoesDoCartao(itemMenu.value))
  const fecharMenu = () => { itemMenu.value = null }

  /*
   * "Já assisti" do cartão de filme: entra no histórico como assistido hoje E sai da faixa.
   * Sem a segunda parte o filme iria para o TOPO (acabou de ganhar a data de hoje) — o oposto
   * do que a pessoa quis dizer. Vale sobretudo para o filme que veio só do playback do Trakt.
   */
  async function marcarFilmeAssistido(item) {
    if (!(await ui.exigirLogin('visto', () => marcarFilmeAssistido(item)))) return
    if (item.tipo !== 'filme') return
    historico.marcar({
      chave: item.chave, tipo: 'filme', id: item.id, titulo: item.titulo,
      ano: Number(item.detalhe) || null, poster: item.poster,
    }, 'hoje')
    continuarStore.ocultar(item.chave) // depois de marcar: a ocultação precisa ser mais recente
    ui.avisar(`“${item.titulo}” marcado como assistido ✓`)
    fecharMenu()
  }

  /* marca o episódio do cartão como visto: o cartão passa para o episódio seguinte */
  async function marcarVisto(item) {
    if (!(await ui.exigirLogin('visto', () => marcarVisto(item)))) return
    if (item.tipo !== 'serie' || !item.temporada || item.estreia) return
    historico.marcarEpisodio(item.chave, item.temporada, item.episodio, {
      chave: item.chave, tipo: 'serie', id: item.id, titulo: item.titulo, poster: item.poster,
    })
    ui.avisar(`${item.etiqueta} marcado como visto ✓`)
    fecharMenu()
  }

  function pausar(item) {
    acompanhamento.alternarPausa(item)
    ui.avisar(`“${item.titulo}” pausada`, { desfazer: () => acompanhamento.alternarPausa(item) })
    fecharMenu()
  }

  function remover(item) {
    continuarStore.ocultar(item.chave)
    ui.avisar(`“${item.titulo}” saiu do Continuar assistindo`)
    fecharMenu()
  }

  const ACOES = { visto: marcarVisto, assisti: marcarFilmeAssistido, pausar, remover }
  function escolherMenu(acao) {
    ACOES[acao]?.(itemMenu.value) // "onde" é um link: o próprio ModalAcoes abre
  }

  return { continuar, itemMenu, opcoesMenu, escolherMenu, marcarVisto }
}
