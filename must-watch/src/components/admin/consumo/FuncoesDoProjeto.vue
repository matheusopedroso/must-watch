<script setup>
/*
 * Admin → Análise → "Funções (24 h)": cada função com as chamadas, os erros (respostas 5xx), o tempo
 * de resposta (a metade e 95% das chamadas respondem até ele) e o tempo de instância cobrado. As com
 * erro e as lentas sobem para o topo (utils/analiseProjeto.js → funcoesEmOrdem).
 * Dados: functions/analiseProjeto.js. Estilos comuns: assets/admin/consumo.scss.
 */
import { computed } from 'vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import GraficoConsumo from '@/components/admin/consumo/GraficoConsumo.vue'
import { numero } from '@/utils/numeros'
import { descreverFuncao } from '@/utils/consumoFirestore'
import { P95_LENTO, duracao, funcoesEmOrdem, taxaDeErro, tempoCobrado } from '@/utils/analiseProjeto'

const props = defineProps({ funcoes: { type: Array, default: null } })

const MAX_GRAFICO = 10
const maisChamadas = computed(() => [...(props.funcoes || [])].sort((a, b) => b.chamadas - a.chamadas).slice(0, MAX_GRAFICO))
const grafico = computed(() => ({
  rotulos: maisChamadas.value.map((f) => f.nome),
  series: [{ rotulo: 'Chamadas', valores: maisChamadas.value.map((f) => f.chamadas), cor: 'teal' }],
}))
const linhas = computed(() => funcoesEmOrdem(props.funcoes || []).map((f) => ({
  ...f, descricao: descreverFuncao(f.nome), taxa: taxaDeErro(f), lenta: f.p95 !== null && f.p95 >= P95_LENTO,
})))
const comErro = computed(() => linhas.value.filter((f) => f.erros > 0).length)
const totalCobrado = computed(() => (props.funcoes || []).reduce((s, f) => s + f.segundos, 0))
</script>

<template>
  <section class="cartao d-grid gap-default" aria-labelledby="analise-funcoes">
    <div class="d-flex align-center justify-between gap-sx flex-wrap">
      <h2 id="analise-funcoes" class="m-0">Funções (24 h)</h2>
      <span v-if="funcoes?.length" class="consumo-tom">
        {{ comErro ? `${comErro} com erro · ` : '' }}{{ tempoCobrado(totalCobrado) }} de instância cobrados
      </span>
    </div>
    <CaixaAviso v-if="!funcoes" tipo="atencao">A conta de serviço das funções precisa do papel "Monitoring Viewer" para ler as funções.</CaixaAviso>
    <EstadoVazio v-else-if="!funcoes.length" compacto titulo="Nenhuma função rodou" />
    <template v-else>
      <GraficoConsumo :rotulos="grafico.rotulos" :series="grafico.series" deitado descricao="Chamadas das funções mais usadas nas últimas 24 horas" />
      <div class="tabela-rolagem">
        <table class="tabela-funcoes">
          <thead>
            <tr>
              <th scope="col">Função</th>
              <th scope="col">Chamadas</th>
              <th scope="col">Erros</th>
              <th scope="col">Tempo (metade · 95%)</th>
              <th scope="col">Cobrado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in linhas" :key="f.nome">
              <th scope="row">
                <span class="consumo-nome">{{ f.nome }}</span>
                <span v-if="f.descricao" class="consumo-tom d-block">{{ f.descricao }}</span>
              </th>
              <td class="consumo-valor" data-rotulo="Chamadas">{{ numero(f.chamadas) }}</td>
              <td class="consumo-valor" data-rotulo="Erros" :class="{ passou: f.erros > 0 }">
                {{ f.erros ? `${numero(f.erros)} (${numero(Math.max(1, Math.round(f.taxa * 100)))}%)` : '–' }}
              </td>
              <td class="consumo-valor" data-rotulo="Metade · 95%" :class="{ quase: f.lenta }">{{ duracao(f.p50) }} · {{ duracao(f.p95) }}</td>
              <td class="consumo-valor" data-rotulo="Cobrado">{{ tempoCobrado(f.segundos) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <span class="consumo-tom">Erros em vermelho; em amarelo, as que passam de {{ duracao(P95_LENTO) }} em 5% das chamadas.</span>
    </template>
  </section>
</template>

<style scoped>
.tabela-rolagem { overflow-x: auto; }
.tabela-funcoes { width: 100%; min-width: 560px; border-collapse: collapse; }
.tabela-funcoes th, .tabela-funcoes td { padding: 8px; text-align: right; vertical-align: top; border-bottom: 1px solid rgba(var(--cream-rgb), 0.06); }
.tabela-funcoes th:first-child { text-align: left; font-weight: 400; }
.tabela-funcoes thead th { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; }
.tabela-funcoes tbody tr:last-child > * { border-bottom: 0; }
/* no celular, cada função vira um bloco: o nome em cima e os 4 números com o rótulo */
@media (max-width: 560px) {
  .tabela-funcoes { min-width: 0; }
  .tabela-funcoes thead { display: none; }
  .tabela-funcoes tr { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; padding: 8px 0; border-bottom: 1px solid rgba(var(--cream-rgb), 0.06); }
  .tabela-funcoes tbody tr:last-child { border-bottom: 0; }
  .tabela-funcoes th, .tabela-funcoes td { padding: 0; border: 0; text-align: left; }
  .tabela-funcoes th[scope="row"] { grid-column: 1 / -1; }
  .tabela-funcoes td::before { content: attr(data-rotulo); display: block; color: var(--muted); font-size: 0.6875rem; }
}
</style>
