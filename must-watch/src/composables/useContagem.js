/*
 * Número que conta de 0 até o valor quando fica visível (os números da vitrine).
 *   const exibido = useContagem(() => numeros.titulos, visivel)   // visivel: ref(Boolean)
 * Começa só quando visível e com valor; o valor mudou depois (carregou): conta do atual até o
 * novo. Quem pede menos movimento (e robô de busca) vê o número final direto.
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { ehRobo } from '@/utils/robo'

const DURACAO = 1400
const suave = (t) => 1 - (1 - t) ** 3 // desacelera no fim

export function useContagem(obterAlvo, visivel) {
  const valor = ref(0)
  let quadro = 0
  const direto = ehRobo() || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)

  function contar(alvo) {
    cancelAnimationFrame(quadro)
    if (direto || typeof requestAnimationFrame === 'undefined') { valor.value = alvo; return }
    const de = valor.value
    const inicio = performance.now()
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / DURACAO)
      valor.value = Math.round(de + (alvo - de) * suave(t))
      if (t < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
  }

  watch([obterAlvo, visivel], ([alvo, ver]) => {
    if (ver && alvo > 0 && alvo !== valor.value) contar(alvo)
  }, { immediate: true })
  onBeforeUnmount(() => cancelAnimationFrame(quadro))
  return valor
}
