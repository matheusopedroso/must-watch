<script setup>
import IconeApp from '@/components/IconeApp.vue'
import { computed } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, marcarFotoQuebrada } from '@/utils/fotosQuebradas'

// Foto redonda de pessoa; sem foto (ou com o link quebrado), mostra a silhueta.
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
  <img v-surgir v-if="fotoOk(foto)" class="foto-pessoa radius-full" :style="estilo" :src="imagem(foto, 'm')" :alt="alt" loading="lazy" @error="marcarFotoQuebrada(foto)" />
  <div v-else class="foto-pessoa vazia flex-center radius-full" :style="estilo" aria-hidden="true">
    <IconeApp nome="pessoa" />
  </div>
</template>

<style scoped>
.foto-pessoa {
  flex: 0 0 auto;
  width: var(--foto-tamanho, 40px);
  height: var(--foto-tamanho, 40px);
  object-fit: cover;
  background: var(--ink-2);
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
