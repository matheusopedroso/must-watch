<script setup>
import { usePulo, vibrar } from '@/composables/useFeedback'
import { computed } from 'vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
  // na página do título não há mais o botão "Quero ver": lá a Lista acende também por ele
  incluirQueroVer: { type: Boolean, default: false },
})
const listas = useListasStore()
const ui = useUiStore()
const ligado = computed(() => listas.estaEmAlgumaLista(props.midia.chave)
  || (props.incluirQueroVer && listas.estaEmQueroVer(props.midia.chave)))
const pulou = usePulo(ligado)
function clicar() {
  vibrar()
  ui.abrirSalvar(props.midia)
}
</script>

<template>
  <button
    class="botao-redondo"
    :class="{ on: ligado, grande, pulou }"
    aria-label="Salvar em uma lista"
    title="Salvar em uma lista"
    @click.stop="clicar"
  >
    <svg class="traco" viewBox="0 0 24 24">
      <path class="marcador" d="M6 3.5h12v17l-6-4-6 4z" />
      <path class="sinal" :d="ligado ? 'm9 9.5 2 2 4-4' : 'M12 6.5v6M9 9.5h6'" />
    </svg>
  </button>
</template>

<style scoped>
.on .marcador {
  fill: var(--gold);
  stroke: var(--gold);
}
.on .sinal {
  stroke: var(--sobre-destaque);
  stroke-width: 2.4;
}
</style>
