<script setup>
/*
 * O chip "Com dublagem" (liga/desliga), com o microfone: <ChipDublagem v-model="dublagem.ativo" />
 * `carregando`: o índice de obras dubladas chegando — o giro no lugar do ícone (o chip não muda de tamanho).
 */
import IconeApp from '@/components/IconeApp.vue'

defineProps({
  carregando: { type: Boolean, default: false },
})
const ativo = defineModel({ type: Boolean, default: false })
</script>

<template>
  <button class="chip d-flex align-center gap-sx" :class="{ ativo }" type="button" :aria-pressed="ativo" :aria-busy="carregando || undefined" @click="ativo = !ativo">
    <span v-if="carregando" class="giro icone" aria-hidden="true" />
    <IconeApp v-else nome="microfone" class="icone" />Com dublagem
  </button>
</template>

