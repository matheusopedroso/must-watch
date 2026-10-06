import { ref, watch } from 'vue'

/*
 * Microinterações compartilhadas:
 *  - vibrar(): toque curto no celular (Android) ao confirmar uma ação;
 *  - usePulo(ligado): true por ~300ms quando algo passa de desligado para ligado,
 *    para o botão dar um "pulo" (classe .pulou, animação no CSS global).
 * As animações respeitam "reduzir movimento" no CSS; a vibração é curta e só vem de toques.
 */
export function vibrar(ms = 10) {
  try { navigator.vibrate?.(ms) } catch { /* navegador sem vibração */ }
}

// duracao: quanto tempo a classe fica (o coração usa mais, para o estouro terminar)
export function usePulo(ligado, duracao = 320) {
  const pulou = ref(false)
  let timer = null
  watch(ligado, (agora, antes) => {
    if (!agora || antes !== false) return
    pulou.value = false
    clearTimeout(timer)
    requestAnimationFrame(() => {
      pulou.value = true
      timer = setTimeout(() => { pulou.value = false }, duracao)
    })
  })
  return pulou
}

/*
 * Número animado: acompanha `alvo` (ref/getter) contando até o valor novo em `duracao` ms,
 * em vez de pular. Na primeira vez já mostra o valor (sem contar do zero ao abrir a página).
 * Com "reduzir movimento", troca direto.
 */
export function useNumeroAnimado(alvo, duracao = 450) {
  const valor = ref(Number(typeof alvo === 'function' ? alvo() : alvo.value) || 0)
  const reduzir = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let quadro = null
  watch(alvo, (novo) => {
    const fim = Number(novo) || 0
    cancelAnimationFrame(quadro)
    if (reduzir || fim === valor.value) { valor.value = fim; return }
    const inicio = valor.value
    const t0 = performance.now()
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / duracao)
      const suave = 1 - (1 - p) ** 3 // desacelera no fim
      valor.value = Math.round(inicio + (fim - inicio) * suave)
      if (p < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
  })
  return valor
}
