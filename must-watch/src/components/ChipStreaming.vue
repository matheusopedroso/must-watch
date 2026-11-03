<script setup>
/*
 * O chip "Nos meus streamings" (liga/desliga), com a tela: o par do ChipDublagem.vue.
 *   <ChipStreaming v-model="streaming.ativo" :rotulo="streaming.rotulo" />
 */
import IconeApp from '@/components/IconeApp.vue'

defineProps({
  rotulo: { type: String, default: 'Nos meus streamings' },
})
const ativo = defineModel({ type: Boolean, default: false })
</script>

<template>
  <button class="chip d-flex align-center gap-sx" :class="{ ativo }" type="button" :aria-pressed="ativo" @click="ativo = !ativo">
    <IconeApp nome="tela" class="icone" />{{ rotulo }}
  </button>
</template>

