<script setup>
/*
 * O topo de uma fila do admin (Relatos, Sugestões, Remoções, pedidos dos Editores): marcar todos,
 * as ações para os marcados e a lembrança dos atalhos de teclado (composables/useTriagem.js).
 *   <CabecalhoTriagem :triagem="t" :total="lista.length" :acoes="[{ id: 'r', rotulo: 'Arquivar' }, { id: 'a', rotulo: 'Resolvido', principal: true }]" @acao="lote" />
 */
import { computed } from 'vue'

const props = defineProps({
  triagem: { type: Object, required: true },
  total: { type: Number, default: 0 },
  acoes: { type: Array, default: () => [] }, // [{ id: 'a' | 'r', rotulo, principal }]
})
defineEmits(['acao'])

const marcados = computed(() => props.triagem.marcados.value.size)
const dica = computed(() => ['J/K anda', 'X marca', ...props.acoes.map((a) => `${a.id.toUpperCase()} ${a.rotulo.toLowerCase()}`)].join(' · '))
</script>

<template>
  <div v-if="total" class="cabecalho-triagem d-flex flex-wrap align-center gap-sx">
    <label class="d-flex align-center gap-sx">
      <input class="marcar" type="checkbox" :checked="triagem.todosMarcados.value" :aria-label="marcados ? 'Desmarcar todos' : 'Marcar todos'" @change="triagem.marcarTodos()" />
      <span>{{ marcados ? `${marcados} ${marcados === 1 ? 'marcado' : 'marcados'}` : 'Marcar todos' }}</span>
    </label>
    <template v-if="marcados">
      <button
        v-for="a in acoes"
        :key="a.id"
        :class="[a.principal ? 'btn-principal' : 'btn-secundario', 'pequeno']"
        type="button"
        :disabled="triagem.ocupado.value"
        @click="$emit('acao', a.id)"
      >{{ a.rotulo }} ({{ marcados }})</button>
      <button class="desmarcar" type="button" @click="triagem.limpar()">Desmarcar</button>
    </template>
    <span v-else class="atalhos-teclado m-l-auto">{{ dica }}</span>
  </div>
</template>

<style scoped>
.cabecalho-triagem { min-height: 40px; padding-inline: 16px; color: var(--muted); font-size: 0.75rem; }
label { cursor: pointer; }
.desmarcar { padding: 0; border: 0; background: none; color: var(--muted); font: inherit; text-decoration: underline; cursor: pointer; }
.desmarcar:hover { color: var(--gold); }
</style>
