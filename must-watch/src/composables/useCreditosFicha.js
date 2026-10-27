/*
 * "Direção de dublagem" e "Tradução" de uma pessoa (pelo nome), do índice indices/creditosFicha
 * (services/firebase/indices.js, guardado no aparelho por um dia). Sem Firebase ou sem índice
 * ainda gerado, fica tudo vazio — as abas simplesmente não aparecem.
 *   const { direcao, traducao, carregando } = useCreditosFicha(() => pessoa.value?.nome)
 */
import { ref, watch } from 'vue'
import { carregarCreditosFicha } from '@/repositorios/indices'

export function useCreditosFicha(obterNome) {
  const direcao = ref([])
  const traducao = ref([])
  const carregando = ref(false)
  let rodada = 0

  watch(obterNome, async (nome) => {
    const minha = ++rodada
    direcao.value = []
    traducao.value = []
    if (!nome) { carregando.value = false; return }
    carregando.value = true
    try {
      const r = await carregarCreditosFicha(nome)
      if (minha !== rodada) return
      direcao.value = r.direcao
      traducao.value = r.traducao
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar direção e tradução:', erro)
    } finally {
      if (minha === rodada) carregando.value = false
    }
  }, { immediate: true })

  return { direcao, traducao, carregando }
}
