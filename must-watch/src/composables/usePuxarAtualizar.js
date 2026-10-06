import { onBeforeUnmount, onMounted, ref } from 'vue'
import { vibrar } from '@/composables/useFeedback'

/*
 * "Puxar para atualizar" (celular): com a página no topo, arrastar para baixo mostra o
 * indicador; soltando depois de LIMITE px, chama `atualizar()` (pode ser async).
 * Devolve { puxada, atualizando } para desenhar o indicador.
 */
const LIMITE = 72
const MAXIMO = 110

export function usePuxarAtualizar(atualizar) {
  const puxada = ref(0)        // quanto o indicador desceu (px, já amortecido)
  const atualizando = ref(false)
  let inicioY = null
  let avisou = false

  function tocar(e) {
    if (atualizando.value || window.scrollY > 0 || e.touches.length !== 1) return
    inicioY = e.touches[0].clientY
    avisou = false
  }
  function mover(e) {
    if (inicioY === null) return
    const dy = e.touches[0].clientY - inicioY
    if (dy <= 0 || window.scrollY > 0) { puxada.value = 0; return }
    puxada.value = Math.min(MAXIMO, dy * 0.5) // amortecido: o dedo anda mais que o indicador
    if (!avisou && puxada.value >= LIMITE) { avisou = true; vibrar(8) } // passou do ponto
  }
  async function soltar() {
    if (inicioY === null) return
    inicioY = null
    if (puxada.value < LIMITE) { puxada.value = 0; return }
    atualizando.value = true
    puxada.value = LIMITE * 0.75
    try {
      await atualizar()
    } finally {
      atualizando.value = false
      puxada.value = 0
    }
  }

  let overscrollAntes = ''
  onMounted(() => {
    // sem isto o Chrome do Android recarrega a página inteira no mesmo gesto
    overscrollAntes = document.documentElement.style.overscrollBehaviorY
    document.documentElement.style.overscrollBehaviorY = 'contain'
    window.addEventListener('touchstart', tocar, { passive: true })
    window.addEventListener('touchmove', mover, { passive: true })
    window.addEventListener('touchend', soltar)
    window.addEventListener('touchcancel', soltar)
  })
  onBeforeUnmount(() => {
    document.documentElement.style.overscrollBehaviorY = overscrollAntes
    window.removeEventListener('touchstart', tocar)
    window.removeEventListener('touchmove', mover)
    window.removeEventListener('touchend', soltar)
    window.removeEventListener('touchcancel', soltar)
  })

  return { puxada, atualizando, LIMITE }
}
