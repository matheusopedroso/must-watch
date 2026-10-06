<script setup>
import { computed } from 'vue'
import { imagem } from '@/services/tmdb'

// Foto redonda de pessoa; sem foto, mostra a silhueta.
// Tamanho: prop `tamanho` (px) ou a variável --foto-tamanho num elemento acima
// (útil para mudar no celular via @media). Padrão: 40px.
const props = defineProps({
  foto: { type: String, default: '' }, // caminho do TMDB ou link completo
  alt: { type: String, default: '' },
  tamanho: { type: Number, default: null },
})
const estilo = computed(() => (props.tamanho ? { '--foto-tamanho': `${props.tamanho}px` } : undefined))
</script>

<template>
  <img v-surgir v-if="foto" class="foto-pessoa" :style="estilo" :src="imagem(foto, 'm')" :alt="alt" loading="lazy" />
  <div v-else class="foto-pessoa vazia" :style="estilo" aria-hidden="true">
    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
  </div>
</template>

<style scoped>
.foto-pessoa {
  flex: 0 0 auto;
  width: var(--foto-tamanho, 40px);
  height: var(--foto-tamanho, 40px);
  border-radius: 50%;
  object-fit: cover;
  background: var(--ink-2);
}
.vazia {
  display: grid;
  place-items: center;
}
.vazia svg {
  width: 42%;
  height: 42%;
  fill: none;
  stroke: var(--muted);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
