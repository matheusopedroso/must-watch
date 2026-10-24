/*
 * Rolagem de lado com setas: diz se há para onde ir à esquerda e à direita (as setas só aparecem
 * nesse caso) e rola um "passo" (85% da largura visível). Atualiza ao rolar, quando o elemento ou
 * o conteúdo mudam de tamanho (ResizeObserver: aba nova, contador que cresce, janela) e ao montar.
 * Quem usa: TrilhoComSetas (cartões) e Abas (as abas que não cabem).
 *
 *   const { podeEsq, podeDir, rolar, atualizar } = useRolagemLateral(elRef)
 *   <div ref="elRef" @scroll.passive="atualizar">…</div>
 *
 * comRoda: a roda do mouse (vertical) também anda de lado enquanto houver para onde ir — para quem
 * não tem trackpad. Sem para onde ir, a roda segue rolando a página.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const FOLGA = 4

export function useRolagemLateral(elemento, { comRoda = false } = {}) {
  const podeEsq = ref(false)
  const podeDir = ref(false)

  function atualizar() {
    const el = elemento.value
    if (!el) return
    podeEsq.value = el.scrollLeft > FOLGA
    podeDir.value = el.scrollLeft + el.clientWidth < el.scrollWidth - FOLGA
  }

  function rolar(direcao) {
    const el = elemento.value
    if (el) el.scrollBy({ left: direcao * el.clientWidth * 0.85, behavior: 'smooth' })
  }

  function pelaRoda(evento) {
    const el = elemento.value
    if (!el || Math.abs(evento.deltaX) >= Math.abs(evento.deltaY)) return // trackpad já rola de lado
    const indo = Math.sign(evento.deltaY)
    if ((indo > 0 && !podeDir.value) || (indo < 0 && !podeEsq.value)) return
    evento.preventDefault()
    el.scrollLeft += evento.deltaY
  }

  let observador = null
  function observar(el) {
    observador?.disconnect()
    if (!el || typeof ResizeObserver === 'undefined') return
    observador = new ResizeObserver(atualizar)
    observador.observe(el)
    if (el.firstElementChild) observador.observe(el.firstElementChild)
  }

  /*
   * A 1ª medida vem do próprio ResizeObserver, que avisa logo depois do layout: ler as medidas
   * ali não força o navegador a recalcular a página (antes, um nextTick por trilho na montagem
   * — "reflow forçado" no Lighthouse). Sem ResizeObserver, o nextTick de antes.
   */
  const medirDepois = () => { if (typeof ResizeObserver === 'undefined') nextTick(atualizar) }

  watch(elemento, (el, antigo) => {
    antigo?.removeEventListener('wheel', pelaRoda)
    if (comRoda) el?.addEventListener('wheel', pelaRoda, { passive: false })
    observar(el)
    medirDepois()
  })
  onMounted(() => {
    const el = elemento.value
    if (comRoda) el?.addEventListener('wheel', pelaRoda, { passive: false })
    observar(el)
    window.addEventListener('resize', atualizar, { passive: true })
    medirDepois()
  })
  onBeforeUnmount(() => {
    observador?.disconnect()
    elemento.value?.removeEventListener('wheel', pelaRoda)
    window.removeEventListener('resize', atualizar)
  })

  return { podeEsq, podeDir, rolar, atualizar }
}
