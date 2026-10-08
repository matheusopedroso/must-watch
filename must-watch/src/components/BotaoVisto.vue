<script setup>
import { usePulo, vibrar } from '@/composables/useFeedback'
/*
 * Olho no pôster: marca como visto (abre a nota) ou, se já estiver em Assistidos, desmarca.
 * Série com episódios marcados: em vez do círculo cheio, um anel que enche conforme os episódios
 * vistos (dos que já foram ao ar) — cheio só quando está em dia. O total vem do resumo da série no
 * TMDB (em cache; o Continuar Assistindo usa o mesmo), buscado só quando o botão aparece na tela.
 */
import { computed, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { resumoSerie } from '@/services/tmdb'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { progressoSerie } from '@/utils/progressoSerie'

const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
})
const historico = useHistoricoStore()
const ui = useUiStore()
const visto = computed(() => historico.jaAssistiu(props.midia.chave))
const pulou = usePulo(computed(() => Boolean(visto.value)))

/* progresso da série (só quando há episódio marcado: série marcada inteira fica no círculo cheio) */
const botao = ref(null)
const resumo = ref(null)
const ehSerie = computed(() => props.midia.tipo === 'serie' && Boolean(props.midia.id))
const episodiosVistos = computed(() => (ehSerie.value ? historico.episodiosDaSerie(props.midia.chave) : 0))
const { stop } = useIntersectionObserver(botao, async ([entrada]) => {
  if (!entrada?.isIntersecting || !ehSerie.value || !episodiosVistos.value) return
  stop()
  resumo.value = await resumoSerie(props.midia.id).catch(() => null)
}, { rootMargin: '200px' })
const progresso = computed(() => (episodiosVistos.value ? progressoSerie(resumo.value, episodiosVistos.value) : null))
const parcial = computed(() => Boolean(progresso.value && progresso.value.fracao < 1))
const rotulo = computed(() => {
  if (parcial.value) return `${progresso.value.vistos} de ${progresso.value.total} episódios vistos — desmarcar a série`
  return visto.value ? 'Desmarcar como visto' : 'Marcar como visto'
})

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
    ref="botao"
    class="botao-redondo"
    :class="{ on: visto && !parcial, parcial, grande, pulou }"
    :style="parcial ? { '--progresso': `${Math.round(progresso.fracao * 100)}%` } : null"
    :aria-label="rotulo"
    :title="rotulo"
    @click.stop="clicar"
  >
    <svg v-if="visto || parcial" viewBox="0 0 24 24"><path class="check" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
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
/* série pela metade: anel verde até onde viu (fundo escuro no meio), certinho verde */
.botao-redondo.parcial {
  background:
    radial-gradient(closest-side, rgba(20, 16, 10, 0.88) 78%, transparent 80% 100%),
    conic-gradient(var(--teal) var(--progresso), rgba(244, 237, 224, 0.18) 0);
}
.parcial .check { stroke: var(--teal); }
</style>
