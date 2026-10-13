/*
 * "Já abriu uma vez": liga quando `fonte` (ref, computed ou função) fica verdadeira e não desliga
 * mais. Para montar um modal só no primeiro uso — <Modal v-if="jaAbriu" :aberto="…" />, com o
 * modal em defineAsyncComponent: sempre na página, o import() dele aconteceria ao abrir a tela.
 * Não volta a false para a animação de fechar não morrer no meio.
 */
import { ref, toValue, watch } from 'vue'

export function useJaAbriu(fonte) {
  const jaAbriu = ref(Boolean(toValue(fonte)))
  if (!jaAbriu.value) {
    const parar = watch(() => Boolean(toValue(fonte)), (aberto) => {
      if (!aberto) return
      jaAbriu.value = true
      parar()
    })
  }
  return jaAbriu
}
