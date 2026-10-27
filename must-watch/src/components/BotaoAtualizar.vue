<script setup>
// Botão redondo "atualizar lista" (força a leitura do servidor). Gira enquanto carrega.
defineProps({
  carregando: { type: Boolean, default: false },
  rotulo: { type: String, default: 'Atualizar lista' },
})
const emit = defineEmits(['atualizar'])
</script>

<template>
  <button class="atualizar" type="button" :disabled="carregando" :title="rotulo" :aria-label="rotulo" @click="emit('atualizar')">
    <svg :class="{ girando: carregando }" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" />
    </svg>
  </button>
</template>

<style scoped>
.atualizar {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  border-radius: 50%;
  background: none;
  color: var(--muted);
  cursor: pointer;
}
.atualizar:hover:not(:disabled) {
  border-color: rgba(var(--gold-rgb), 0.5);
  color: var(--gold);
}
svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.girando {
  animation: girar 0.8s linear infinite;
}
</style>
