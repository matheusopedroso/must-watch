<script setup>
/*
 * Boas-vindas → "O que te trouxe ao Must Watch?": organizar, dublagem ou os dois (utils/foco.js).
 * Aplica na hora (composables/useFoco.js): a ordem dos passos seguintes, a Início e a aba em que
 * os títulos abrem já mudam. Pular deixa "Os dois".
 */
import EscolhaFoco from '@/components/EscolhaFoco.vue'
import { useFoco } from '@/composables/useFoco'

const { foco } = useFoco()
</script>

<template>
  <div class="d-grid gap-default">
    <EscolhaFoco v-model="foco" />
    <p class="nota txt-color-muted">Nada some do app: só muda o que vem primeiro. Dá para trocar em Configurações → Conteúdo.</p>
  </div>
</template>

<style scoped>
.nota { margin: 0; font-size: 0.75rem; line-height: 1.5; }
</style>
