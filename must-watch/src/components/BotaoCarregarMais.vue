<script setup>
/*
 * "Carregar mais" no fim das listas paginadas. Quem usa decide quando mostrar (v-if).
 * `automatico` (rolagem infinita, como na tela "Ver tudo" da pessoa): carrega sozinho quando o
 * botão chega perto da tela; o botão continua ali, para quem navega pelo teclado ou se o
 * observador não existir.
 */
import { ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

const props = defineProps({
  restantes: { type: Number, default: 0 }, // 0: não mostra a contagem
  automatico: { type: Boolean, default: false },
})
const emit = defineEmits(['carregar'])

const alvo = ref(null)
useIntersectionObserver(alvo, ([entrada]) => {
  if (props.automatico && entrada?.isIntersecting) emit('carregar')
}, { rootMargin: '600px 0px' })
</script>

<template>
  <div ref="alvo" class="carregar-mais">
    <button class="btn primary-line" type="button" @click="emit('carregar')">
      Carregar mais<template v-if="restantes"> ({{ restantes }})</template>
    </button>
  </div>
</template>

<style scoped>
.carregar-mais {
  display: flex;
  justify-content: center;
  margin-top: 24px;
}
.btn {
  min-width: 170px;
  justify-content: center;
}
</style>
