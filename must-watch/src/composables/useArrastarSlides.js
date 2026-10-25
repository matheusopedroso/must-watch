/*
 * Arrastar um trilho de slides com o MOUSE — no celular o dedo já rola o trilho nativamente
 * (scroll-snap), e o touchpad rola para o lado sozinho. Usado pelo carrossel das Sugestões
 * (CarrosselEscolhas.vue). O banner troca por fade, sem trilho: composables/useGestoSlides.js.
 *
 *   const arrasto = useArrastarSlides(trilhoRef, { posicao, aoComecar, aoSoltar, limitar })
 *   <div ref="trilhoRef" v-on="arrasto.eventos" :class="{ arrastando: arrasto.arrastando.value }">
 *
 * Durante o arrasto o trilho segue o mouse (o CSS desliga o snap com `.arrastando`); ao soltar,
 * `aoSoltar({ dx, inicio })` decide o slide de destino (utils/arrasto.js). O clique que vem
 * logo depois de um arrasto não vale — `cliqueLiberado()` — para não abrir o título sem querer.
 *
 * `aoRodar(direcao)` (opcional): o gesto horizontal do touchpad passa UM slide por gesto
 * (+1 / -1). Serve para slides largos como o banner, em que o snap devolveria o trilho ao
 * mesmo título se o gesto não passasse da metade. A rolagem vertical da página não é tocada.
 */
import { ref } from 'vue'
import { LIMIAR_ARRASTO, LIMIAR_TROCA } from '@/utils/arrasto'

export function useArrastarSlides(trilhoRef, opcoes = {}) {
  const {
    posicao = () => 0, // o slide no centro, guardado ao apertar
    limitar = (scroll) => scroll, // até onde o mouse pode levar o trilho
    aoComecar = () => {},
    aoSoltar = () => {},
    aoRodar = null,
  } = opcoes

  const arrastando = ref(false)
  let arrasto = null // { x, scroll, inicio, moveu }
  let ignorarClique = false

  function soltar(e) {
    if (!arrasto) return
    const { x, inicio, moveu } = arrasto
    arrasto = null
    if (!moveu) return
    trilhoRef.value?.releasePointerCapture?.(e.pointerId)
    arrastando.value = false
    ignorarClique = true
    setTimeout(() => { ignorarClique = false }, 0)
    aoSoltar({ dx: e.clientX - x, inicio })
  }

  const eventos = {
    pointerdown(e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !trilhoRef.value) return
      arrasto = { x: e.clientX, scroll: trilhoRef.value.scrollLeft, inicio: posicao(), moveu: false }
    },
    pointermove(e) {
      const el = trilhoRef.value
      if (!arrasto || !el) return
      const dx = e.clientX - arrasto.x
      if (!arrasto.moveu) {
        if (Math.abs(dx) < LIMIAR_ARRASTO) return
        arrasto.moveu = true
        arrastando.value = true
        el.setPointerCapture?.(e.pointerId)
        aoComecar()
      }
      el.scrollLeft = limitar(arrasto.scroll - dx)
    },
    pointerup: soltar,
    pointercancel: soltar,
    dragstart(e) { e.preventDefault() }, // imagem não vira "arrastar arquivo"
  }

  /* touchpad: um gesto (com a inércia que vem depois) = um slide */
  const FIM_DO_GESTO = 160 // ms sem eventos de roda = o gesto acabou
  let rodado = 0
  let rodou = false
  let gestoTimer = null
  if (aoRodar) {
    eventos.wheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return // vertical ou pinça: é da página
      e.preventDefault()
      clearTimeout(gestoTimer)
      gestoTimer = setTimeout(() => { rodado = 0; rodou = false }, FIM_DO_GESTO)
      if (rodou) return
      rodado += e.deltaX
      if (Math.abs(rodado) < LIMIAR_TROCA) return
      rodou = true
      aoRodar(Math.sign(rodado))
    }
  }

  return {
    arrastando,
    eventos,
    emAndamento: () => Boolean(arrasto?.moveu),
    cliqueLiberado: () => !ignorarClique,
  }
}
