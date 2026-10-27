<script setup>
/*
 * "Carregar mais" no fim das listas paginadas. Quem usa decide quando mostrar (v-if).
 * `automatico` (rolagem infinita, como na tela "Ver tudo" da pessoa e na Busca): carrega sozinho
 * quando o botão chega perto da tela; o botão continua ali, para quem navega pelo teclado ou se o
 * observador não existir.
 * `carregando` (lista que vem da rede, como a Busca): mostra "Carregando…", não pede duas vezes e,
 * terminada a página, pede a próxima se o botão AINDA estiver perto (a página nova não encheu a
 * tela — um filtro escondeu quase tudo). No máximo MAX_SEGUIDAS assim sem a pessoa rolar: depois,
 * só tocando, para um filtro que esconde tudo não sair baixando página atrás de página.
 */
import { ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

const MAX_SEGUIDAS = 3

const props = defineProps({
  restantes: { type: Number, default: 0 }, // 0: não mostra a contagem
  automatico: { type: Boolean, default: false },
  carregando: { type: Boolean, default: false },
})
const emit = defineEmits(['carregar'])

const alvo = ref(null)
const perto = ref(false)
let seguidas = 0

function pedir() {
  if (!props.automatico || props.carregando || seguidas >= MAX_SEGUIDAS) return
  seguidas++
  emit('carregar')
}

useIntersectionObserver(alvo, ([entrada]) => {
  perto.value = Boolean(entrada?.isIntersecting)
  if (perto.value) pedir()
  else seguidas = 0 // a pessoa rolou: volta a valer o automático
}, { rootMargin: '600px 0px' })

watch(() => props.carregando, (agora) => { if (!agora && perto.value) pedir() })

function tocar() {
  if (props.carregando) return
  seguidas = 0
  emit('carregar')
}
</script>

<template>
  <div ref="alvo" class="d-flex justify-center m-t-sm">
    <button class="btn primary-line" type="button" :disabled="carregando" @click="tocar">
      <template v-if="carregando">Carregando…</template>
      <template v-else>Carregar mais<template v-if="restantes"> ({{ restantes }})</template></template>
    </button>
  </div>
</template>

<style scoped>
.btn {
  min-width: 170px;
  justify-content: center;
}
.btn:disabled { opacity: 0.55; cursor: default; }
</style>
