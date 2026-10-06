<script setup>
import { usePulo, vibrar } from '@/composables/useFeedback'
import { computed } from 'vue'
import { useListasStore } from '@/stores/listas'

const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
})
const listas = useListasStore()
const ligado = computed(() => listas.estaEmQueroVer(props.midia.chave))
const pulou = usePulo(ligado)
function clicar() {
  vibrar()
  listas.alternarQueroVer(props.midia)
}
</script>

<template>
  <button
    class="botao-redondo"
    :class="{ on: ligado, grande, pulou }"
    :aria-label="ligado ? 'Tirar de Quero ver' : 'Quero ver'"
    :title="ligado ? 'Tirar de Quero ver' : 'Quero ver'"
    @click.stop="clicar"
  >
    <svg viewBox="0 0 24 24">
      <path
        d="M12 21s-7.5-4.9-10-9.4C.5 8.5 2 5 5.3 5c2 0 3.4 1.2 4.2 2.5C10.3 6.2 11.7 5 13.7 5 17 5 18.5 8.5 17 11.6 14.5 16.1 12 21 12 21z"
      />
    </svg>
  </button>
</template>

<style scoped>
.on svg path {
  fill: var(--gold);
  stroke: var(--gold);
}
</style>
