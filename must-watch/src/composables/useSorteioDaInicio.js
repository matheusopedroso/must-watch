/*
 * O sorteio das Sugestões da Início: entrar no modo "home" ao montar, sortear de novo quando
 * um filtro muda e o "Sortear novamente" (botão e puxar no celular), que tem um limite por dia
 * para quem não é admin (utils/limiteSorteio.js). Trocar filtro não gasta sorteio.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useSessaoStore } from '@/stores/sessao'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { temChave } from '@/services/tmdb/cliente'
import { LIMITE_SORTEIOS, registrarSorteio, restantesHoje } from '@/utils/limiteSorteio'
import { avisoSemSorteios } from '@/utils/sugestoes'

/* comFiltros = false: a Início em banner, sem filtros na tela (ver inicioSemFiltros em stores/sessao.js) */
export function useSorteioDaInicio({ comFiltros = true } = {}) {
  const sessao = useSessaoStore()
  const config = useConfigStore()
  const conta = useContaStore()
  const ui = useUiStore()

  const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
  const sorteiosHoje = useLocalStorage('mustwatch:sorteios', null)
  const agora = ref(Date.now()) // atualiza ao voltar para a tela (vira o dia)
  const restantes = computed(() => (ehAdmin.value ? Infinity : restantesHoje(sorteiosHoje.value, agora.value)))

  function sortearNovamente() {
    agora.value = Date.now()
    if (sessao.estado === 'carregando') return
    if (restantes.value <= 0) {
      ui.avisar(avisoSemSorteios(LIMITE_SORTEIOS))
      return
    }
    if (!ehAdmin.value) sorteiosHoje.value = registrarSorteio(sorteiosHoje.value, agora.value)
    return sessao.sortear()
  }

  // qualquer filtro mudou: sorteia de novo (sem contar no limite)
  watch(
    () => [
      sessao.tipoConteudo,
      sessao.tvSubtipo,
      sessao.filtroRapido,
      sessao.momento,
      JSON.stringify(config.filtros),
      JSON.stringify(sessao.filtrosExtras),
    ],
    () => {
      if (sessao.modo === 'home') sessao.garantirSorteio()
    },
  )

  onMounted(() => {
    sessao.definirModo('home')
    sessao.inicioSemFiltros = !comFiltros
    // sem a barra de filtros, os de cada visita (tipo, chip, momento) voltam ao padrão
    if (!comFiltros) {
      sessao.tipoConteudo = 'todos'
      sessao.filtroRapido = 'sugestao'
      sessao.momento = null
    }
    if (temChave()) sessao.garantirSorteio()
    agora.value = Date.now()
  })

  return { restantes, sortearNovamente }
}
