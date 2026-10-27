<script setup>
/* O chip "Com dublagem" (liga/desliga), com o microfone: <ChipDublagem v-model="dublagem.ativo" /> */
import IconeApp from '@/components/IconeApp.vue'

const ativo = defineModel({ type: Boolean, default: false })
</script>

<template>
  <button class="chip d-flex align-center gap-sx" :class="{ ativo }" type="button" :aria-pressed="ativo" @click="ativo = !ativo">
    <IconeApp nome="microfone" class="icone" />Com dublagem
  </button>
</template>

<style scoped>
.icone { width: 16px; height: 16px; stroke-width: 1.8; }
</style>
