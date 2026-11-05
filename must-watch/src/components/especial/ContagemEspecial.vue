<script setup>
/*
 * A contagem regressiva da página especial (utils/especiais.js → contagemRegressiva): dias, horas
 * e minutos até a data do admin, andando a cada 30 s. Quando chega a hora, vira o aviso do evento
 * por 24 h (momentoDaContagem): "É hoje!" (ou o texto do admin) e, havendo um título em destaque
 * na página, o "Comece por" ele. Depois disso, some.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { contagemRegressiva, momentoDaContagem } from '@/utils/especiais'
import { formatarData } from '@/utils/datas'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  rotulo: { type: String, default: 'Faltam' },
  ate: { type: String, required: true },
  hoje: { type: String, default: '' }, // o texto quando chega a hora (sem ele, "É hoje!")
  titulo: { type: Object, default: null }, // o título em destaque da página, para o "Comece por"
})
const ui = useUiStore()
const agora = ref(Date.now())
let relogio = null
onMounted(() => { relogio = window.setInterval(() => { agora.value = Date.now() }, 30 * 1000) })
onBeforeUnmount(() => window.clearInterval(relogio))

const momento = computed(() => momentoDaContagem(props.ate, agora.value))
const falta = computed(() => contagemRegressiva(props.ate, agora.value))
const partes = computed(() => [
  { valor: falta.value.dias, rotulo: falta.value.dias === 1 ? 'dia' : 'dias' },
  { valor: falta.value.horas, rotulo: falta.value.horas === 1 ? 'hora' : 'horas' },
  { valor: falta.value.minutos, rotulo: 'min' },
])
const quando = computed(() => formatarData(props.ate, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }))
</script>

<template>
  <section v-if="momento === 'antes'" class="contagem d-flex flex-wrap align-center gap-md p-default radius-default m-b-xl" :aria-label="`${rotulo}: ${partes.map((p) => `${p.valor} ${p.rotulo}`).join(', ')}`">
    <span class="d-grid">
      <strong class="rotulo">{{ rotulo }}</strong>
      <small class="txt-color-muted">{{ quando }}</small>
    </span>
    <span class="d-flex gap-sx m-l-auto" aria-hidden="true">
      <span v-for="p in partes" :key="p.rotulo" class="parte d-grid radius-sx p-sx">
        <strong>{{ p.valor }}</strong>
        <small>{{ p.rotulo }}</small>
      </span>
    </span>
  </section>

  <!-- chegou a hora: o aviso do evento, por 24 h -->
  <section v-else-if="momento === 'agora'" class="contagem evento d-flex flex-wrap align-center gap-md p-default radius-default m-b-xl" role="status">
    <span class="d-grid">
      <strong class="chamada">{{ hoje || 'É hoje!' }}</strong>
      <small class="txt-color-muted">{{ quando }}</small>
    </span>
    <button v-if="titulo" class="comece d-flex align-center gap-sx p-sx radius-sx m-l-auto" type="button" @click="ui.abrirDetalhes(titulo)">
      <img v-if="titulo.poster" class="poster radius-sx" :src="imagem(titulo.poster, 'c')" alt="" />
      <span class="d-grid">
        <small>Comece por</small>
        <strong>{{ titulo.titulo }}</strong>
      </span>
    </button>
  </section>
</template>

<style scoped>
.contagem { border: 1px solid rgba(var(--gold-rgb), 0.35); background: rgba(var(--gold-rgb), 0.06); }
.rotulo { font-size: 1.125rem; }
small { font-size: 0.8125rem; }
.parte { min-width: 72px; text-align: center; background: rgba(var(--gold-rgb), 0.12); }
.parte strong { font-size: 1.875rem; line-height: 1.1; color: var(--gold); font-variant-numeric: tabular-nums; }
/* o evento: a borda acesa e um brilho que pulsa devagar */
.evento { border-color: rgba(var(--gold-rgb), 0.7); background: rgba(var(--gold-rgb), 0.12); animation: brilho-evento 2.4s ease-in-out infinite; }
.chamada { color: var(--gold); font-family: var(--display); font-size: clamp(1.5rem, 3vw, 2rem); line-height: 1.1; }
.comece { border: 1px solid rgba(var(--gold-rgb), 0.4); background: rgba(var(--ink-rgb), 0.4); color: var(--cream); font: inherit; text-align: left; cursor: pointer; }
.comece:hover, .comece:focus-visible { border-color: var(--gold); }
.comece strong { font-size: 0.9375rem; }
.poster { width: 40px; aspect-ratio: 2 / 3; object-fit: cover; }
@keyframes brilho-evento {
  0%, 100% { box-shadow: 0 0 0 0 rgba(var(--gold-rgb), 0); }
  50% { box-shadow: 0 0 32px 0 rgba(var(--gold-rgb), 0.25); }
}
@media (prefers-reduced-motion: reduce) { .evento { animation: none; } }
@media (max-width: 560px) {
  .contagem > span:last-child { margin-left: 0; width: 100%; }
  .parte { flex: 1; min-width: 0; }
  .comece { margin-left: 0; width: 100%; }
}
</style>
