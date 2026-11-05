<script setup>
/*
 * Admin → Desempenho: uma tabela de grupos (por tela, por build) com o p75 de LCP, INP e CLS,
 * cada um na cor da nota (bom · melhorar · ruim, utils/desempenho.js).
 */
import { formatarMetrica } from '@/utils/desempenho'

defineProps({
  titulo: { type: String, required: true },
  grupos: { type: Array, default: () => [] }, // [{ nome, n, metricas: { lcp: { p75, n, nota } … } }]
  nomeDe: { type: Function, default: (n) => n },
})
const COLUNAS = ['lcp', 'inp', 'cls']
</script>

<template>
  <section class="cartao">
    <h2>{{ titulo }}</h2>
    <p v-if="!grupos.length" class="texto">Ainda poucas medições para separar.</p>
    <div v-else class="rolagem">
      <table class="tabela w-full">
        <thead>
          <tr>
            <th scope="col">{{ titulo.replace(/^Por /, '').replace(/^./, (c) => c.toUpperCase()) }}</th>
            <th scope="col" class="txt-align-right">Medições</th>
            <th v-for="c in COLUNAS" :key="c" scope="col" class="txt-align-right">{{ c.toUpperCase() }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in grupos" :key="g.nome">
            <th scope="row">{{ nomeDe(g.nome) }}</th>
            <td class="txt-align-right txt-color-muted">{{ g.n }}</td>
            <td v-for="c in COLUNAS" :key="c" class="txt-align-right" :class="g.metricas[c].nota" :title="`${g.metricas[c].n} amostra(s)`">
              {{ formatarMetrica(c, g.metricas[c].p75) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.rolagem { overflow-x: auto; }
.tabela { border-collapse: collapse; font-size: 0.7812rem; }
.tabela th, .tabela td { padding: 8px; border-bottom: 1px solid rgba(var(--cream-rgb), 0.07); white-space: nowrap; }
.tabela thead th { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.06em; text-align: left; }
.tabela thead th.txt-align-right { text-align: right; }
.tabela tbody th { font-weight: 600; text-align: left; }
.bom { color: var(--teal); }
.melhorar { color: var(--gold); }
.ruim { color: var(--erro); }
</style>
