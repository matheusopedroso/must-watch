<script setup>
// Chips Tudo / Filmes / Séries. v-model: 'todos' | 'filme' | 'serie'
const tipo = defineModel({ type: String, default: 'todos' })
const OPCOES = [
  { valor: 'todos', rotulo: 'Tudo' },
  { valor: 'filme', rotulo: 'Filmes' },
  { valor: 'serie', rotulo: 'Séries' },
]
</script>

<template>
  <div class="filtro-tipo" role="group" aria-label="Filtrar por tipo">
    <button
      v-for="o in OPCOES"
      :key="o.valor"
      class="chip"
      :class="{ ativo: tipo === o.valor }"
      type="button"
      :aria-pressed="tipo === o.valor"
      @click="tipo = o.valor"
    >
      {{ o.rotulo }}
    </button>
  </div>
</template>

<style scoped>
.filtro-tipo {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 760px) {
  .filtro-tipo {
    justify-content: flex-start;
  }
}
</style>
