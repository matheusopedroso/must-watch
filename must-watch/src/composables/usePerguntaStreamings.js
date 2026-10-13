/*
 * Boas-vindas da Início: depois do 1º login, pergunta UMA vez quais streamings a pessoa assina
 * (é o que mais melhora "onde assistir" e as sugestões). Responder ou "Agora não" não pergunta
 * de novo; muda em Ajustes. Quem já escolheu (inclusive em outro aparelho) não é perguntado,
 * nem quem passou (ou está passando) pelas boas-vindas do primeiro acesso: lá já tem o passo.
 *   jaAbriu  o modal só é baixado quando abre pela primeira vez (ver HomeView.vue)
 */
import { ref, watch } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { CHAVE_PERGUNTOU_STREAMINGS as CHAVE, lerBoasVindas } from '@/utils/boasVindas'

const ESPERA_MS = 3000 // a Início aparecer e as preferências da conta chegarem

export function usePerguntaStreamings() {
  const config = useConfigStore()
  const conta = useContaStore()
  const jaAbriu = ref(false)
  const aberto = ref(false)

  const semServicos = () => !(config.filtros.streamingSelecionados || []).length

  function perguntar() {
    if (!conta.conectadoGoogle || !semServicos() || lerBoasVindas()) return
    try { if (localStorage.getItem(CHAVE)) return } catch { return }
    setTimeout(() => {
      if (!semServicos() || !conta.conectadoGoogle) return
      try { localStorage.setItem(CHAVE, String(Date.now())) } catch { /* sem armazenamento */ }
      jaAbriu.value = true
      aberto.value = true
    }, ESPERA_MS)
  }
  watch(() => conta.conectadoGoogle, perguntar, { immediate: true })

  return { jaAbriu, aberto }
}
