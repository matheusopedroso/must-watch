<script setup>
/* Campo de busca das listas (lupa + limpar). Uso: <BuscaLista v-model="busca" placeholder="..." /> */
const busca = defineModel({ type: String, default: '' })
defineProps({
  placeholder: { type: String, default: 'Buscar' },
  rotulo: { type: String, default: '' },
})
</script>

<template>
  <label class="busca-lista">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    <input v-model="busca" type="search" :placeholder="placeholder" :aria-label="rotulo || placeholder" />
    <button v-if="busca" class="limpar" type="button" aria-label="Limpar busca" @click="busca = ''">×</button>
  </label>
</template>

<style scoped>
.busca-lista {
  display: flex; align-items: center; gap: 8px; margin: 0 0 16px; padding: 0 16px; min-height: 42px;
  border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.12); background: rgba(244, 237, 224, 0.03);
}
.busca-lista:focus-within { border-color: rgba(var(--gold-rgb), 0.5); }
svg { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
input {
  flex: 1; min-width: 0; border: 0; outline: none; background: none; color: var(--cream);
  font-family: var(--ui); font-size: 13px;
}
input::-webkit-search-cancel-button { display: none; }
.limpar { border: 0; background: none; color: var(--muted); font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }
</style>
