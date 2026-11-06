<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  opcoes: {
    type: Array,
    default: () => [
      { valor: 'ativo', rotulo: 'Em atividade' },
      { valor: 'aposentado', rotulo: 'Aposentado' },
      { valor: 'falecido', rotulo: 'Falecido' },
    ],
  },
  rotulo: { type: String, default: 'Situação' },
})
const emit = defineEmits(['update:modelValue'])
const valorExibido = computed(() => props.modelValue || props.opcoes[0]?.valor || '')
</script>

<template>
  <div class="campo-situacao">
    <span class="rotulo">{{ rotulo }}</span>
    <div class="situacoes" role="radiogroup" :aria-label="rotulo">
      <button
        v-for="opcao in opcoes"
        :key="opcao.valor"
        class="situacao"
        :class="{ ativa: valorExibido === opcao.valor }"
        type="button"
        role="radio"
        :aria-checked="valorExibido === opcao.valor"
        @click="emit('update:modelValue', opcao.valor)"
      >{{ opcao.rotulo }}</button>
    </div>
  </div>
</template>

<style scoped>
.campo-situacao { display: grid; gap: 8px; }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; }
.situacoes {
  display: flex; gap: 4px; padding: 4px; border-radius: var(--raio-pilula);
  border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03);
}
.situacao {
  flex: 1; min-height: 36px; padding: 0 8px; border: 0; border-radius: var(--raio-pilula); background: none;
  color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; cursor: pointer;
}
.situacao:hover { color: var(--cream); }
.situacao.ativa { background: var(--selecao); color: var(--sobre-selecao); }
</style>
