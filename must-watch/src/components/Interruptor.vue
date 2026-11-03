<script setup>
/* Chave liga/desliga (role="switch"), para preferências: Ajustes, filtros. v-model booleano. */
defineProps({
  modelValue: { type: Boolean, default: false },
  rotulo: { type: String, required: true }, // para leitores de tela
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <button
    class="interruptor"
    :class="{ ligado: modelValue }"
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="rotulo"
    :title="rotulo"
    :disabled="disabled"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="bolinha" aria-hidden="true" />
  </button>
</template>

<style scoped>
.interruptor {
  position: relative; flex: 0 0 auto; width: 40px; height: 24px; padding: 0; border: 0; border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.18); cursor: pointer; transition: background 0.2s;
}
.interruptor.ligado { background: var(--teal); }
.interruptor:disabled { opacity: 0.5; cursor: default; }
.interruptor:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.bolinha {
  position: absolute; top: 4px; left: 4px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
  transition: transform 0.2s;
}
.ligado .bolinha { transform: translateX(16px); }
@media (prefers-reduced-motion: reduce) { .interruptor, .bolinha { transition: none; } }
</style>
