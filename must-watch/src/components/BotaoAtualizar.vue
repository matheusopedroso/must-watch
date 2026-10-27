<script setup>
import IconeApp from '@/components/IconeApp.vue'
// Botão redondo "atualizar lista" (força a leitura do servidor). Gira enquanto carrega.
defineProps({
  carregando: { type: Boolean, default: false },
  rotulo: { type: String, default: 'Atualizar lista' },
})
const emit = defineEmits(['atualizar'])
</script>

<template>
  <button class="atualizar" type="button" :disabled="carregando" :title="rotulo" :aria-label="rotulo" @click="emit('atualizar')">
    <IconeApp nome="sincronizar" :class="{ girando: carregando }" />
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
}
.girando {
  animation: girar 0.8s linear infinite;
}
</style>
