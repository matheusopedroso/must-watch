<script setup>
/*
 * "Sortear novamente" das Sugestões: a única ação do sorteio, botão principal dourado, com
 * quantos sorteios ainda restam hoje (admin não tem limite). Aparece embaixo dos cartões ou
 * dentro do banner (components/inicio/SugestoesDaInicio.vue).
 */
defineProps({
  carregando: { type: Boolean, default: false },
  restantes: { type: Number, default: Infinity },
})
defineEmits(['sortear'])
</script>

<template>
  <button
    class="sortear d-inline-flex align-center"
    type="button"
    :disabled="carregando || restantes <= 0"
    :title="restantes <= 0 ? 'Sem sorteios por hoje: volta amanhã' : ''"
    @click="$emit('sortear')"
  >
    <span aria-hidden="true">🎲</span>
    {{ restantes <= 0 ? 'Volta amanhã' : 'Sortear novamente' }}
    <span v-if="Number.isFinite(restantes) && restantes > 0" class="sortear-restantes" :aria-label="`${restantes} restantes hoje`">{{ restantes }}</span>
  </button>
</template>

<style scoped>
.sortear {
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--raio-pilula);
  background: var(--gold);
  color: var(--sobre-destaque);
  box-shadow: 0 10px 24px rgba(var(--gold-rgb), 0.2);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
}
.sortear:hover { filter: brightness(1.06); }
.sortear:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.sortear-restantes {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--raio-pilula);
  background: color-mix(in srgb, var(--sobre-destaque) 16%, transparent);
  color: var(--sobre-destaque);
  font-size: var(--texto-min);
  letter-spacing: 0;
}
</style>
