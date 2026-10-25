<script setup>
/*
 * Os chips de status de uma tela (a lista aberta, Perfil → Filmes / Séries): "Todos" e um chip por
 * status, com a bolinha da cor dele e quantos são (utils/statusTitulo.js → opcoesDeStatus).
 *
 *   <FiltroStatus v-model="status" :opcoes="opcoes" />
 *
 * opcoes: [{ id, rotulo, total, cor? }] — `cor` é o id do status (vira var(--status-<cor>)).
 */
defineProps({
  opcoes: { type: Array, required: true },
  rotulo: { type: String, default: 'Filtrar por status' },
})
const status = defineModel({ type: String, default: 'todos' })
</script>

<template>
  <div class="filtro-status d-flex align-center gap-sx" role="group" :aria-label="rotulo">
    <button
      v-for="o in opcoes"
      :key="o.id"
      type="button"
      class="chip d-inline-flex align-center gap-sx"
      :class="{ ativo: status === o.id }"
      :aria-pressed="status === o.id"
      @click="status = o.id"
    >
      <i v-if="o.cor" class="bolinha radius-full" :style="{ background: `var(--status-${o.cor})` }" aria-hidden="true" />
      {{ o.rotulo }}
      <span class="total">{{ o.total.toLocaleString('pt-BR') }}</span>
    </button>
  </div>
</template>

<style scoped>
.bolinha { display: block; width: 8px; height: 8px; flex: 0 0 auto; }
.total { opacity: 0.6; font-weight: 600; }
/* o ativo é claro (como no "Todos" da referência): a bolinha continua aparecendo */
.chip.ativo { background: var(--cream); border-color: var(--cream); color: var(--ink); }
</style>
