/*
 * Trilho horizontal (faixas da Início): setas do cabeçalho + arrastar com o mouse.
 *   const trilho = useTrilho(trilhoRef)
 *   <div ref="trilhoRef" v-on="trilho.eventos" :class="{ arrastando: trilho.arrastando.value }">
 *   setas: trilho.rolar(-1 | 1), :disabled="!trilho.podeVoltar.value" / "!trilho.podeAvancar.value"
 * No celular o dedo já rola o trilho; o arrasto aqui é só para mouse. O clique que vem
 * depois de um arrasto é ignorado (não abre o item sem querer).
 *
 * As imagens dos itens: trilho.pedeImagem(i) — até a pessoa mexer no trilho (rolar, tocar, as
 * setas, o foco), só as dos itens que cabem em duas telas dele; depois, todas (o loading="lazy"
 * do navegador segue pedindo as que chegam perto). O lazy sozinho baixava umas 13 por faixa no
 * celular, onde aparecem 2 e meia.
 *   <img :src="trilho.pedeImagem(i) ? url : undefined" loading="lazy">
 */
import { onMounted, ref } from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'

const LIMIAR = 6 // px até contar como arrasto

export function useTrilho(trilhoRef) {
  const podeVoltar = ref(false)
  const podeAvancar = ref(false)
  const arrastando = ref(false)
  const porTela = ref(0) // quantos itens cabem de uma vez (medido); 0 = ainda não mediu: sem limite
  const mexeu = ref(false)
  const pedeImagem = (i) => mexeu.value || !porTela.value || i < porTela.value * 2
  const liberar = () => { mexeu.value = true }

  function atualizar() {
    const el = trilhoRef.value
    if (!el) { podeVoltar.value = false; podeAvancar.value = false; return }
    const limite = Math.max(0, el.scrollWidth - el.clientWidth)
    podeVoltar.value = el.scrollLeft > 4
    podeAvancar.value = el.scrollLeft < limite - 4
    const item = el.firstElementChild
    if (item?.offsetWidth) porTela.value = Math.ceil(el.clientWidth / item.offsetWidth)
  }

  function rolar(direcao = 1) {
    const el = trilhoRef.value
    if (el) el.scrollBy({ left: direcao * el.clientWidth * 0.9, behavior: 'smooth' })
  }

  let arrasto = null
  let ignorarClique = false
  const eventos = {
    pointerdown(e) {
      liberar()
      if (e.pointerType !== 'mouse' || e.button !== 0 || !trilhoRef.value) return
      arrasto = { x: e.clientX, scroll: trilhoRef.value.scrollLeft, moveu: false }
    },
    pointermove(e) {
      if (!arrasto || !trilhoRef.value) return
      const dx = e.clientX - arrasto.x
      if (!arrasto.moveu) {
        if (Math.abs(dx) < LIMIAR) return
        arrasto.moveu = true
        arrastando.value = true
        trilhoRef.value.setPointerCapture?.(e.pointerId)
      }
      trilhoRef.value.scrollLeft = arrasto.scroll - dx
    },
    pointerup(e) {
      if (!arrasto) return
      const moveu = arrasto.moveu
      arrasto = null
      if (!moveu) return
      trilhoRef.value?.releasePointerCapture?.(e.pointerId)
      arrastando.value = false
      ignorarClique = true
      setTimeout(() => { ignorarClique = false }, 0)
    },
    pointercancel(e) { eventos.pointerup(e) },
    dragstart(e) { e.preventDefault() }, // imagens não saem "voando" ao arrastar
  }

  // fase de captura: o clique de depois do arrasto não chega aos itens
  useEventListener(trilhoRef, 'click', (e) => {
    if (ignorarClique) { e.preventDefault(); e.stopPropagation() }
  }, { capture: true })
  useEventListener(trilhoRef, 'scroll', () => { liberar(); atualizar() }, { passive: true })
  useEventListener(trilhoRef, 'focusin', liberar)
  useResizeObserver(trilhoRef, atualizar)
  onMounted(atualizar)

  return { podeVoltar, podeAvancar, arrastando, rolar, atualizar, eventos, pedeImagem }
}
