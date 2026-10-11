<script setup>
/*
 * Uma seção da Início que só se MONTA quando chega perto da tela.
 *
 * Antes, abrir a Início montava tudo de uma vez, e cada faixa dispara as consultas dela no
 * próprio mount. A pior é "Grátis nos streamings": uma descoberta mais UMA consulta de "onde
 * assistir" por candidato — até 25 requisições ao TMDB por uma faixa que, no celular, está a
 * duas telas de distância e que muita gente nunca rola até ver.
 *
 * Como funciona: a seção vira um espaço reservado até o observador avisar que ela está a 600 px
 * de aparecer; aí o conteúdo entra e o observador é desligado — montou, montou para sempre, e
 * rolar para cima e para baixo não remonta nada.
 *
 * O espaço reservado existe para a página não encolher: sem ele, a Início teria a altura só do
 * que está montado, a barra de rolagem mentiria e voltar para a Início não conseguiria
 * restaurar a posição anterior. Ele some assim que o conteúdo entra.
 *
 * Sem IntersectionObserver (navegador antigo), monta na hora: a faixa aparecer é mais
 * importante que economizar a consulta.
 */
import { ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

defineProps({
  /* altura aproximada da faixa, só enquanto ela não montou (uma faixa típica dá ~360 px) */
  altura: { type: Number, default: 360 },
})

const raiz = ref(null)
const montada = ref(false)

const { stop, isSupported } = useIntersectionObserver(
  raiz,
  ([entrada]) => {
    if (!entrada?.isIntersecting) return
    montada.value = true
    stop()
  },
  { rootMargin: '600px 0px' },
)
if (!isSupported.value) montada.value = true
</script>

<template>
  <div ref="raiz" :style="montada ? null : { minHeight: `${altura}px` }">
    <slot v-if="montada" />
  </div>
</template>
