<script setup>
import { computed } from 'vue'

// Cabeçalho das listas das páginas (rótulo pequeno + contagem).
// O slot recebe as ações à direita (filtros, botões).
const props = defineProps({
  rotulo: { type: String, required: true },
  total: { type: Number, default: 0 },
  singular: { type: String, required: true },
  plural: { type: String, required: true },
})
const titulo = computed(() => `${props.total} ${props.total === 1 ? props.singular : props.plural}`)
</script>

<template>
  <div class="cabecalho-painel">
    <div class="textos">
      <div class="rotulo">{{ rotulo }}</div>
      <h2>{{ titulo }}</h2>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.cabecalho-painel {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.textos {
  margin-right: auto;
}
.rotulo {
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}
h2 {
  margin: 0;
  font-family: var(--display);
  font-size: 1.5rem;
  line-height: 1.05;
}
@media (max-width: 760px) {
  .cabecalho-painel {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
