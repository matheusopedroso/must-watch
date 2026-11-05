<script setup>
/*
  Controle de faixa com duas alças (mínimo e máximo).
  São dois <input type="range"> sobrepostos: só as bolinhas recebem o toque,
  então cada uma pode ser arrastada separadamente.
*/
import { computed } from 'vue'

const props = defineProps({
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  passo: { type: Number, default: 1 },
  modelValue: { type: Array, required: true }, // [inicio, fim]
  rotuloInicio: { type: String, default: 'Mínimo' },
  rotuloFim: { type: String, default: 'Máximo' },
})
const emit = defineEmits(['update:modelValue'])

const inicio = computed(() => props.modelValue[0])
const fim = computed(() => props.modelValue[1])
const pct = (v) => ((v - props.min) / (props.max - props.min)) * 100

// as alças nunca se cruzam
function mudarInicio(e) {
  emit('update:modelValue', [Math.min(Number(e.target.value), fim.value), fim.value])
}
function mudarFim(e) {
  emit('update:modelValue', [inicio.value, Math.max(Number(e.target.value), inicio.value)])
}
</script>

<template>
  <div class="faixa">
    <div class="trilho">
      <div class="preenchido" :style="{ left: pct(inicio) + '%', right: 100 - pct(fim) + '%' }" />
    </div>
    <input
      type="range"
      :min="min"
      :max="max"
      :step="passo"
      :value="inicio"
      :aria-label="rotuloInicio"
      :style="{ zIndex: inicio > max - (max - min) * 0.1 ? 5 : 3 }"
      @input="mudarInicio"
    />
    <input type="range" :min="min" :max="max" :step="passo" :value="fim" :aria-label="rotuloFim" @input="mudarFim" />
  </div>
</template>

<style scoped>
.faixa {
  position: relative;
  height: 32px;
}
.trilho {
  position: absolute;
left: 8px;
right: 8px;
top: 50%;
  height: 4px;
  transform: translateY(-50%);
border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.14);
}
.preenchido {
  position: absolute;
top: 0;
bottom: 0;
border-radius: var(--raio-pilula);
  background: var(--gold);
}
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
margin: 0;
  background: none;
  pointer-events: none;
  -webkit-appearance: none;
  appearance: none;
  z-index: 4;
}
input::-webkit-slider-runnable-track {
  background: none;
  height: 100%;
}
input::-moz-range-track,
input::-moz-range-progress {
  background: none;
}
input::-webkit-slider-thumb {
  -webkit-appearance: none;
  pointer-events: auto;
  width: 24px;
  height: 24px;
margin-top: 8px;
  border-radius: 50%;
  background: var(--cream);
  border: 3px solid var(--gold);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  cursor: grab;
}
input::-moz-range-thumb {
  pointer-events: auto;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--cream);
  border: 3px solid var(--gold);
  cursor: grab;
}
input:focus-visible::-webkit-slider-thumb {
  outline: 2px solid var(--cream);
  outline-offset: 2px;
}
</style>
