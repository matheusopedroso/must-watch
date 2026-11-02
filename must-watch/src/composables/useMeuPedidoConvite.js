/*
 * O pedido da lista de espera de quem entrou com o Google e ainda não tem acesso (tela de entrar,
 * views/EntrarView.vue). 1 leitura (pedidosConvite/{uid}), só nesse caso:
 *   aprovado   o admin já liberou (functions/listaEspera.js): o token é renovado para trazer o
 *              acesso, a pessoa entra com "Você foi aceito no beta! 🎉" e passa pelas boas-vindas
 *   pendente   a tela mostra "Você está na lista" (components/app/FormListaEspera.vue)
 *   nenhum     a tela oferece pedir, já com a conta
 *
 *   const { pedido, conferindo, entrando } = useMeuPedidoConvite(() => destino.value)
 */
import { computed, ref, toValue, watch } from 'vue'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { cancelarBoasVindas, iniciarBoasVindas } from '@/utils/boasVindas'

export function useMeuPedidoConvite(destino = '/') {
  const conta = useContaStore()
  const ui = useUiStore()
  const pedido = ref(null)
  const conferindo = ref(false)
  const entrando = ref(false)
  const semAcessoGoogle = computed(() => conta.verificada && conta.conectadoGoogle && !conta.acesso)

  /* aprovado: o acesso já está na conta, só falta o token novo trazê-lo */
  async function entrar() {
    entrando.value = true
    const novo = iniciarBoasVindas(toValue(destino))
    try {
      await conta.atualizar(true)
    } finally {
      entrando.value = false
    }
    if (conta.acesso) ui.avisar('Você foi aceito no beta! 🎉')
    else if (novo) cancelarBoasVindas()
  }

  async function conferir() {
    conferindo.value = true
    try {
      const { lerMeuPedido } = await import('@/repositorios/listaEspera')
      pedido.value = await lerMeuPedido()
    } catch {
      pedido.value = null
    } finally {
      conferindo.value = false
    }
    if (pedido.value?.status === 'aprovado') await entrar()
  }

  watch(semAcessoGoogle, (sim) => { if (sim) conferir(); else pedido.value = null }, { immediate: true })

  return { pedido, conferindo, entrando, semAcessoGoogle }
}
