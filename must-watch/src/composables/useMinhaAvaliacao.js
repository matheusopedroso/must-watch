/*
 * A sua avaliação de um título ou episódio: ler, publicar e apagar (stores/avaliacoes.js), para a
 * caixa de avaliar da página (components/avaliacoes/CaixaAvaliacao.vue). Sem internet, a store
 * guarda no aparelho e publica quando a conexão volta.
 *
 *   const { minha, salvando, publicar, apagar } = useMinhaAvaliacao(() => props.chave)
 *
 * O "Avaliar" do topo da página (DetalhesView, EpisodioView) não abre mais modal: ele pede a
 * caixa (pedirAvaliacao) e a seção da aba Detalhes rola até ela e abre para escrever
 * (aoPedirAvaliacao). O pedido fica guardado até a seção montar — a aba pode estar trocando.
 */
import { computed, onMounted, ref, toValue, watch } from 'vue'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useUiStore } from '@/stores/ui'

const pedido = ref(false)
export const pedirAvaliacao = () => { pedido.value = true }
export function aoPedirAvaliacao(fazer) {
  const atender = () => { if (!pedido.value) return; pedido.value = false; fazer() }
  onMounted(atender)
  watch(pedido, atender)
}

export function useMinhaAvaliacao(chave) {
  const avaliacoes = useAvaliacoesStore()
  const ui = useUiStore()
  const salvando = ref(false)
  const minha = computed(() => (toValue(chave) ? avaliacoes.obter(toValue(chave)) : null))

  /* { nota (0 a 10), notaDublagem (estrelas ou null), descricao, spoiler } → true se salvou */
  async function publicar(dados) {
    const k = toValue(chave)
    if (!k || salvando.value) return false
    if (!(await ui.exigirLogin('avaliar', () => publicar(dados)))) return false
    salvando.value = true
    try {
      // as tags antigas (do modal de antes) continuam: a caixa nova não mexe nelas
      const resultado = await avaliacoes.salvar(k, { tags: minha.value?.tags || [], ...dados })
      await avaliacoes.carregarPublicas(k)
      ui.avisar(resultado?.publicada
        ? 'Avaliação publicada ✓'
        : resultado?.pendente ? 'Salva no aparelho: publica quando a internet voltar ✓' : 'Avaliação salva neste aparelho ✓')
      return true
    } finally {
      salvando.value = false
    }
  }

  async function apagar() {
    const k = toValue(chave)
    if (!k || salvando.value) return false
    salvando.value = true
    try {
      await avaliacoes.remover(k)
      await avaliacoes.carregarPublicas(k)
      ui.avisar('Avaliação apagada')
      return true
    } finally {
      salvando.value = false
    }
  }

  return { minha, salvando, publicar, apagar }
}
