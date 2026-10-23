/*
 * v-revelar: o bloco entra subindo e aparecendo quando chega na tela (uma vez só).
 *   <li v-revelar="i * 60">   o número é o atraso em ms (cartões em cascata)
 * Um IntersectionObserver só para a página toda. Sem animação (já visível na hora) para quem
 * pede menos movimento, para robô de busca (utils/robo.js: a captura do Google não fica com
 * blocos invisíveis) e em navegador sem IntersectionObserver. Visual: .revela / .revelado no
 * CSS de quem usa (views/VitrineView.vue).
 */
import { ehRobo } from '@/utils/robo'

let observador = null
function obterObservador() {
  if (!observador && typeof IntersectionObserver !== 'undefined') {
    observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        e.target.classList.add('revelado')
        observador.unobserve(e.target)
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 })
  }
  return observador
}

const poucoMovimento = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default {
  mounted(el, { value }) {
    el.classList.add('revela')
    if (value) el.style.setProperty('--atraso', `${Number(value) || 0}ms`)
    const io = ehRobo() || poucoMovimento() ? null : obterObservador()
    if (io) io.observe(el)
    else el.classList.add('revelado')
  },
  unmounted(el) {
    observador?.unobserve(el)
  },
}
