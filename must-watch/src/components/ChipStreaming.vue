<script setup>
/*
 * O chip "Nos meus streamings" (liga/desliga), com a tela: o par do ChipDublagem.vue.
 *   <ChipStreaming v-model="streaming.ativo" :rotulo="streaming.rotulo" :carregando="streaming.esperando" />
 * `carregando`: buscando o onde assistir — o giro no lugar do ícone (o chip não muda de tamanho).
 */
import IconeApp from '@/components/IconeApp.vue'

defineProps({
  rotulo: { type: String, default: 'Nos meus streamings' },
  carregando: { type: Boolean, default: false },
})
const ativo = defineModel({ type: Boolean, default: false })
</script>

<template>
  <button class="chip d-flex align-center gap-sx" :class="{ ativo }" type="button" :aria-pressed="ativo" :aria-busy="carregando || undefined" @click="ativo = !ativo">
    <span v-if="carregando" class="giro icone" aria-hidden="true" />
    <IconeApp v-else nome="tela" class="icone" />{{ rotulo }}
  </button>
</template>

