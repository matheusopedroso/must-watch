<script setup>
import { usePulo, vibrar } from '@/composables/useFeedback'
/* Olho no pôster: marca como visto (abre a nota) ou, se já estiver em Assistidos, desmarca */
import { computed } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
})
const historico = useHistoricoStore()
const ui = useUiStore()
const visto = computed(() => historico.jaAssistiu(props.midia.chave))
const pulou = usePulo(computed(() => Boolean(visto.value)))

function clicar() {
  vibrar()
  if (visto.value) {
    historico.desmarcar(props.midia.chave)
    ui.avisar(`“${props.midia.titulo}” saiu de Assistidos`)
  } else {
    ui.abrirMarcarVisto(props.midia)
  }
}
</script>

<template>
  <button
    class="botao-redondo"
    :class="{ on: visto, grande, pulou }"
    :aria-label="visto ? 'Desmarcar como visto' : 'Marcar como visto'"
    :title="visto ? 'Desmarcar como visto' : 'Marcar como visto'"
    @click.stop="clicar"
  >
    <svg v-if="visto" viewBox="0 0 24 24"><path class="check" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
    <svg v-else viewBox="0 0 24 24">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  </button>
</template>

<style scoped>
.botao-redondo.on {
  background: var(--teal);
}
.check {
  stroke: #0e1a18;
  stroke-width: 2.6;
}
</style>
