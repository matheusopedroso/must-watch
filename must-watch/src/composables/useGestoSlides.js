/*
 * Gesto para passar slides SEM trilho rolando — o banner das Sugestões troca de título por fade
 * (BannerEscolhas.vue). O dedo ou o mouse puxa para o lado e, passando de LIMIAR_TROCA, vai para o
 * vizinho; o touchpad passa um por gesto. Na vertical, a página rola normal (o alvo usa
 * `touch-action: pan-y`). O clique que vem logo depois de um puxão não vale — cliqueLiberado().
 *
 *   const gesto = useGestoSlides({ aoPassar: (direcao) => …, aoComecar, aoTerminar })
 *   <div v-on="gesto.eventos" :class="{ arrastando: gesto.arrastando.value }">
 *   direcao: +1 (próximo, puxou para a esquerda) ou -1 (anterior)
 */
import { ref } from 'vue'
import { LIMIAR_ARRASTO, LIMIAR_TROCA } from '@/utils/arrasto'

export function useGestoSlides({ aoPassar, aoComecar = () => {}, aoTerminar = () => {} }) {
  const arrastando = ref(false)
  let gesto = null // { id, x, y, moveu }
  let ignorarClique = false

  function terminar(e, vale = true) {
    if (!gesto || e.pointerId !== gesto.id) return
    const { x, moveu } = gesto
    gesto = null
    if (!moveu) return
    arrastando.value = false
    ignorarClique = true
    setTimeout(() => { ignorarClique = false }, 0)
    const dx = e.clientX - x
    if (vale && Math.abs(dx) >= LIMIAR_TROCA) aoPassar(dx < 0 ? 1 : -1)
    aoTerminar()
  }

  const eventos = {
    pointerdown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      gesto = { id: e.pointerId, x: e.clientX, y: e.clientY, moveu: false }
    },
    pointermove(e) {
      if (!gesto || e.pointerId !== gesto.id || gesto.moveu) return
      const dx = Math.abs(e.clientX - gesto.x)
      const dy = Math.abs(e.clientY - gesto.y)
      if (dy > LIMIAR_ARRASTO && dy >= dx) { gesto = null; return } // vertical: é a página rolando
      if (dx < LIMIAR_ARRASTO) return
      gesto.moveu = true
      arrastando.value = true
      e.currentTarget?.setPointerCapture?.(e.pointerId)
      aoComecar()
    },
    pointerup: (e) => terminar(e),
    pointercancel: (e) => terminar(e, false),
    dragstart(e) { e.preventDefault() }, // imagem não vira "arrastar arquivo"
  }

  /* touchpad: um gesto horizontal (com a inércia que vem depois) = um slide */
  const FIM_DO_GESTO = 160 // ms sem eventos de roda = o gesto acabou
  let rodado = 0
  let rodou = false
  let gestoTimer = null
  eventos.wheel = (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return // vertical ou pinça: é da página
    e.preventDefault()
    clearTimeout(gestoTimer)
    gestoTimer = setTimeout(() => { rodado = 0; rodou = false }, FIM_DO_GESTO)
    if (rodou) return
    rodado += e.deltaX
    if (Math.abs(rodado) < LIMIAR_TROCA) return
    rodou = true
    aoPassar(Math.sign(rodado))
  }

  return { arrastando, eventos, cliqueLiberado: () => !ignorarClique }
}
