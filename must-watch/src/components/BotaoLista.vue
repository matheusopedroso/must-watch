<script setup>
/*
 * Salvar em uma lista: o ícone de lista com "+" (vira ✓ quando o título já está em alguma). O
 * marcador ficou para o "Quero ver" (BotaoQueroVer.vue), que é o "guardar para depois" de sempre.
 */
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
    <svg aria-hidden="true" class="traco" viewBox="0 0 24 24">
      <path class="linhas" d="M4 6.5h12M4 12h12M4 17.5h7" />
      <path class="sinal" :d="ligado ? 'm14 17.5 2.2 2.2 4.3-4.4' : 'M17.5 14.5v6M14.5 17.5h6'" />
    </svg>
  </button>
</template>

<style scoped>
.on .linhas,
.on .sinal {
  stroke: var(--gold);
}
.on .sinal { stroke-width: 2.4; }
</style>
