/*
 * Os títulos começados no Stremio/Nuvio (configuracoes/addon → comecados), compartilhados pelo
 * "Terminou de ver?" da Início (components/TerminouFora.vue) e pela página Começados (views/ComecadosView.vue).
 * A regra é de utils/comecadosFora.js.
 *
 * Custo: 1 leitura por sessão (a primeira das duas telas que abrir), e só para quem tem o recurso
 * (plano pago). Terminei / Tirar / Ainda não: 1 gravação cada; vencidos e repetidos saem numa gravação.
 */
import { computed, ref, watch } from 'vue'
import { usePlano } from '@/composables/usePlano'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { adiarComecados, apagarComecados, lerAddon } from '@/repositorios/addon'
import { comecadoJaVisto, midiaDoComecado, separarComecados } from '@/utils/comecadosFora'

// a leitura vale pela sessão (voltar para a Início ou abrir a página não lê de novo)
const comecados = ref(null)
let pedido = null

export function useComecados() {
  const plano = usePlano()
  const conta = useContaStore()
  const historico = useHistoricoStore()
  const ui = useUiStore()

  const pode = computed(() => Boolean(conta.pareceGoogle && plano.pode('conectarApps')))
  const carregando = computed(() => pode.value && comecados.value === null)

  watch(pode, async (sim) => {
    if (!sim || comecados.value || pedido) return
    pedido = lerAddon().then((r) => r.comecados).catch(() => ({}))
    comecados.value = await pedido
  }, { immediate: true })

  const separados = computed(() => separarComecados(comecados.value || {}, { jaVisto: (item) => comecadoJaVisto(item, historico) }))

  // os vencidos e repetidos saem do documento (uma gravação), assim que aparecem
  watch(() => separados.value.descartar, (descartar) => {
    if (!descartar.length || !comecados.value) return
    const resto = { ...comecados.value }
    descartar.forEach((chave) => delete resto[chave])
    comecados.value = resto
    apagarComecados(descartar).catch(() => {})
  }, { immediate: true })

  function tirar(item) {
    const resto = { ...comecados.value }
    delete resto[item.chave]
    comecados.value = resto
    apagarComecados([item.chave]).catch(() => {})
  }

  function terminei(item) {
    const midia = midiaDoComecado(item)
    if (item.tipo === 'serie') historico.marcarEpisodio(midia.chave, Number(item.temporada), Number(item.episodio), midia)
    else historico.marcar(midia, 'hoje')
    ui.avisar('Marcado como visto ✓')
    tirar(item)
  }

  function adiar(item) {
    const agora = Date.now()
    comecados.value = { ...comecados.value, [item.chave]: { ...comecados.value[item.chave], adiadoEm: agora } }
    adiarComecados([item.chave], agora).catch(() => {})
  }

  return {
    pode, carregando,
    lista: computed(() => separados.value.lista),
    perguntar: computed(() => separados.value.perguntar),
    terminei, tirar, adiar,
  }
}
