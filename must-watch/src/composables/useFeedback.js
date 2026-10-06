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

export function usePulo(ligado) {
  const pulou = ref(false)
  let timer = null
  watch(ligado, (agora, antes) => {
    if (!agora || antes !== false) return
    pulou.value = false
    clearTimeout(timer)
    requestAnimationFrame(() => {
      pulou.value = true
      timer = setTimeout(() => { pulou.value = false }, 320)
    })
  })
  return pulou
}
