<script setup>
import { usePulo, vibrar } from '@/composables/useFeedback'
/*
 * Sininho "Acompanhar": o título entra em "Suas estreias" (Início) com a data de lançamento ou do
 * próximo episódio, mesmo antes de sair. Mesmo formato do coração (BotaoQueroVer); precisa de conta Google.
 */
import { computed } from 'vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
})
const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()
const ligado = computed(() => acompanhamento.estaAcompanhando(props.midia.chave))
const pulou = usePulo(ligado, 500)

async function clicar() {
  if (!(await ui.exigirLogin('lista', () => clicar()))) return
  vibrar()
  const seguindo = acompanhamento.alternarAcompanhar(props.midia)
  ui.avisar(seguindo ? 'Acompanhando ✓ — aparece em “Suas estreias”, na Início' : 'Deixou de acompanhar')
}
</script>

<template>
  <button
    class="botao-redondo"
    :class="{ on: ligado, grande, pulou }"
    :aria-pressed="ligado"
    :aria-label="ligado ? 'Deixar de acompanhar' : 'Acompanhar: avisar em “Suas estreias”'"
    :title="ligado ? 'Acompanhando — tocar de novo deixa de acompanhar' : 'Acompanhar: avisar em “Suas estreias”, na Início'"
    @click.stop="clicar"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  </button>
</template>

<style scoped>
.on svg path { stroke: var(--gold); }
.on svg path:first-child { fill: var(--gold); }
</style>
