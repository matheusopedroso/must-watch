<script setup>
/* Os números do período (mesmo visual das estatísticas de Assistidos). As horas são estimativa:
   o histórico não guarda a duração de cada título (utils/retrospectiva.js MINUTOS_POR_*). */
import { computed } from 'vue'
import { contar } from '@/utils/retrospectiva'
import { numero } from '@/utils/numeros'

const props = defineProps({ resumo: { type: Object, required: true } })

const numeros = computed(() => {
  const r = props.resumo
  return [
    { valor: `≈ ${numero(r.horas)} h`, rotulo: 'de tela (estimativa)', destaque: true },
    { valor: r.filmes.length, rotulo: r.filmes.length === 1 ? 'filme' : 'filmes' },
    { valor: r.series.length, rotulo: r.series.length === 1 ? 'série' : 'séries' },
    { valor: r.episodios, rotulo: r.episodios === 1 ? 'episódio' : 'episódios' },
    { valor: r.sequencia, rotulo: r.sequencia === 1 ? 'dia seguido, no máximo' : 'dias seguidos, no máximo' },
    { valor: r.notaMedia ? `★ ${numero(r.notaMedia)}` : '—', rotulo: r.notaMedia ? 'sua nota média' : 'sem notas suas' },
  ]
})
const legenda = computed(() => contar(props.resumo.titulos, 'título assistido', 'títulos assistidos'))
</script>

<template>
  <section class="numeros d-grid gap-sx" :aria-label="legenda">
    <div v-for="n in numeros" :key="n.rotulo" class="numero radius-default" :class="{ destaque: n.destaque }">
      <strong>{{ n.valor }}</strong>
      <span>{{ n.rotulo }}</span>
    </div>
  </section>
</template>

<style scoped>
/* minmax(0, 1fr): um número comprido não alarga a coluna (o texto corta com "…") */
.numeros { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 720px) { .numeros { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1000px) { .numeros { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
.numero {
  display: grid;
  gap: 4px;
  padding: 16px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  text-align: center;
  animation: subir 0.35s ease both;
}
.numero strong {
  overflow: hidden;
  color: var(--gold);
  font-family: var(--display);
  font-size: 1.5rem;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.numero span { color: var(--muted); font-size: 0.75rem; }
.numero.destaque { border-color: rgba(var(--gold-rgb), 0.35); background: rgba(var(--gold-rgb), 0.08); }
</style>
