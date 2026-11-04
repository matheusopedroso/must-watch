/*
 * O bloco já está perto da tela? Vira true quando ele chega a `margem` da borda de baixo (e fica):
 * para só então pedir as imagens dele.
 *
 *   const faixa = ref(null)
 *   const perto = usePerto(faixa)              // até 1 tela abaixo
 *   <img :src="perto ? url : undefined" loading="lazy">
 *
 * Por quê: o loading="lazy" do navegador já baixa o que está a até ~1.250 px da tela (2.500 px em
 * rede lenta) — na Início do celular, as capas de quase todas as faixas, antes de a pessoa rolar
 * (umas 30, ~700 KB). Uma tela de folga basta para a capa chegar antes de aparecer.
 * Um IntersectionObserver só para cada margem. Robô de busca, navegador sem IntersectionObserver:
 * true na hora.
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { ehRobo } from '@/utils/robo'

const observadores = new Map() // margem -> { io, avisos: Map(el -> função) }

function observador(margem) {
  if (!observadores.has(margem)) {
    const avisos = new Map()
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        avisos.get(e.target)?.()
        avisos.delete(e.target)
        io.unobserve(e.target)
      }
    }, { rootMargin: `0px 0px ${margem} 0px` })
    observadores.set(margem, { io, avisos })
  }
  return observadores.get(margem)
}

export function usePerto(alvo, { margem = '100%' } = {}) {
  const perto = ref(false)
  let el = null
  function largar() {
    if (!el) return
    const o = observadores.get(margem)
    o?.avisos.delete(el)
    o?.io.unobserve(el)
    el = null
  }
  // o bloco pode nascer depois (v-if): observa quando ele aparece
  watch(() => alvo.value?.$el ?? alvo.value, (novo) => {
    if (perto.value || novo === el) return
    largar()
    if (!novo) return
    if (typeof IntersectionObserver === 'undefined' || ehRobo()) { perto.value = true; return }
    el = novo
    const { io, avisos } = observador(margem)
    avisos.set(el, () => { perto.value = true; el = null })
    io.observe(el)
  }, { immediate: true, flush: 'post' })
  onBeforeUnmount(largar)
  return perto
}
