<script setup>
/*
 * Os cartões de números do Perfil (PainelPerfil.vue): filmes, séries, episódios, tempo
 * (estimado) e a sequência de dias seguidos. Tudo do que já está no aparelho
 * (utils/numerosPerfil.js): nenhuma consulta.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { formatarHoras } from '@/utils/numerosPerfil'

const props = defineProps({
  numeros: { type: Object, required: true }, // numerosDoPerfil()
})

// filmes e séries abrem as telas deles (views/BibliotecaView.vue), já no "Assistidos"/"Concluídas"
const filmes = { name: 'biblioteca', params: { tipo: 'filmes' }, query: { status: 'assistidos' } }
const series = { name: 'biblioteca', params: { tipo: 'series' } }
const cartoes = computed(() => {
  const n = props.numeros
  return [
    { id: 'filmes', rotulo: 'Filmes', valor: n.filmes.toLocaleString('pt-BR'), para: filmes },
    { id: 'series', rotulo: 'Séries', valor: n.series.toLocaleString('pt-BR'), para: series },
    { id: 'episodios', rotulo: 'Episódios', valor: n.episodios.toLocaleString('pt-BR'), para: series },
    { id: 'tempo', rotulo: 'Tempo assistido', valor: formatarHoras(n.minutos), nota: 'estimado', para: { name: 'retrospectiva' } },
    { id: 'sequencia', rotulo: 'Sequência', valor: `${n.sequencia} ${n.sequencia === 1 ? 'dia' : 'dias'}`, nota: 'seguidos', para: null },
  ]
})
</script>

<template>
  <ul class="numeros d-grid gap-default m-0 p-0" aria-label="Seus números">
    <li v-for="c in cartoes" :key="c.id">
      <component :is="c.para ? RouterLink : 'div'" :to="c.para || undefined" class="numero d-grid gap-sx p-default radius-default">
        <span class="rotulo">{{ c.rotulo }}</span>
        <strong class="valor">{{ c.valor }}</strong>
        <small v-if="c.nota" class="nota">{{ c.nota }}</small>
      </component>
    </li>
  </ul>
</template>

<style scoped>
.numeros { list-style: none; grid-template-columns: repeat(5, minmax(0, 1fr)); }
.numero {
  height: 100%;
  align-content: start;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  text-decoration: none;
  transition: border-color 0.18s ease, background 0.18s ease;
}
a.numero:hover { border-color: rgba(var(--gold-rgb), 0.35); background: rgba(var(--cream-rgb), 0.06); }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.valor { font-family: var(--display); font-size: clamp(24px, 2.4vw, 32px); line-height: 1.1; }
.nota { color: var(--muted); font-size: 12px; }

/* tablet: 3 em cima, 2 embaixo; celular: 2 por linha, o último ocupa a linha toda */
@media (max-width: 1100px) { .numeros { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 560px) {
  .numeros { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .numeros li:last-child { grid-column: 1 / -1; }
}
</style>
