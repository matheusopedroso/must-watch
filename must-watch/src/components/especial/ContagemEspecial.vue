<script setup>
/*
 * A contagem regressiva da página especial (utils/especiais.js → contagemRegressiva): dias, horas
 * e minutos até a data do admin, andando de minuto em minuto. Acabou, some.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { contagemRegressiva } from '@/utils/especiais'
import { formatarData } from '@/utils/datas'

const props = defineProps({
  rotulo: { type: String, default: 'Faltam' },
  ate: { type: String, required: true },
})
const agora = ref(Date.now())
let relogio = null
onMounted(() => { relogio = window.setInterval(() => { agora.value = Date.now() }, 30 * 1000) })
onBeforeUnmount(() => window.clearInterval(relogio))

const falta = computed(() => contagemRegressiva(props.ate, agora.value))
const partes = computed(() => [
  { valor: falta.value.dias, rotulo: falta.value.dias === 1 ? 'dia' : 'dias' },
  { valor: falta.value.horas, rotulo: falta.value.horas === 1 ? 'hora' : 'horas' },
  { valor: falta.value.minutos, rotulo: 'min' },
])
const quando = computed(() => formatarData(props.ate, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }))
</script>

<template>
  <section v-if="!falta.acabou" class="contagem d-flex flex-wrap align-center gap-md p-default radius-default m-b-xl" :aria-label="`${rotulo}: ${partes.map((p) => `${p.valor} ${p.rotulo}`).join(', ')}`">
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
</template>

<style scoped>
.contagem { border: 1px solid rgba(var(--gold-rgb), 0.35); background: rgba(var(--gold-rgb), 0.06); }
.rotulo { font-size: 18px; }
small { font-size: 13px; }
.parte { min-width: 72px; text-align: center; background: rgba(var(--gold-rgb), 0.12); }
.parte strong { font-size: 30px; line-height: 1.1; color: var(--gold); font-variant-numeric: tabular-nums; }
@media (max-width: 560px) {
  .contagem > span:last-child { margin-left: 0; width: 100%; }
  .parte { flex: 1; min-width: 0; }
}
</style>
