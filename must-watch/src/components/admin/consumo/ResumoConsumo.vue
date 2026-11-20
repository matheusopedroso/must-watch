<script setup>
/*
 * Os 4 cartões do consumo do Firestore: hoje contra a cota grátis, o excedente de hoje, o mês até
 * agora e a projeção. Na Visão geral (ConsumoFirestore.vue) e no topo da Análise.
 * resumo: utils/consumoFirestore.js → resumoDoConsumo. Estilos: assets/admin/consumo.scss.
 */
import { computed } from 'vue'
import { hora } from '@/utils/datas'
import { numero } from '@/utils/numeros'
import { COTA_GRATIS, TIPOS, emDolar, emReais, fracaoDaCota } from '@/utils/consumoFirestore'

const props = defineProps({ resumo: { type: Object, required: true } })
const ROTULOS = { leituras: 'Leituras', gravacoes: 'Gravações', exclusoes: 'Exclusões' }

const linhas = computed(() => TIPOS.map((t) => {
  const n = props.resumo.hoje?.[t] || 0
  const f = fracaoDaCota(t, n)
  return { tipo: t, rotulo: ROTULOS[t], n, cota: COTA_GRATIS[t], pct: Math.min(100, Math.round(f * 100)), passou: f > 1, quase: f > 0.8 && f <= 1 }
}))
// os dias do mês que passaram da cota (o que de fato vira cobrança)
const diasPagos = computed(() => (props.resumo.porDia || []).filter((d) => d.custo > 0).length)
</script>

<template>
  <div class="grade-consumo d-grid gap-sx">
    <div class="cartao d-grid gap-default">
      <span class="consumo-rotulo">Hoje, contra a cota grátis</span>
      <div v-for="l in linhas" :key="l.tipo" class="d-grid gap-sx">
        <div class="d-flex align-center justify-between gap-sx">
          <span class="consumo-nome">{{ l.rotulo }}</span>
          <span class="consumo-valor" :class="{ passou: l.passou, quase: l.quase }">{{ numero(l.n) }} <small>de {{ numero(l.cota) }}</small></span>
        </div>
        <div class="trilho" role="img" :aria-label="`${l.rotulo}: ${numero(l.n)} de ${numero(l.cota)} grátis`">
          <span class="cheio" :class="{ passou: l.passou, quase: l.quase }" :style="{ width: `${l.pct}%` }" />
        </div>
      </div>
      <span class="consumo-tom">A cota volta às {{ hora(resumo.hoje.vira) }} (meia-noite do Pacífico).</span>
    </div>

    <div class="cartao d-grid gap-sx">
      <span class="consumo-rotulo">Excedente de hoje</span>
      <strong class="consumo-numero">{{ emDolar(resumo.hoje.custo) }}</strong>
      <span class="consumo-tom">≈ {{ emReais(resumo.hoje.custo) }}{{ resumo.hoje.custo ? '' : ' · dentro da cota' }}</span>
    </div>

    <div class="cartao d-grid gap-sx">
      <span class="consumo-rotulo">No mês até agora</span>
      <strong class="consumo-numero">{{ emDolar(resumo.mes.custo) }}</strong>
      <span class="consumo-tom">≈ {{ emReais(resumo.mes.custo) }} · {{ diasPagos }} {{ diasPagos === 1 ? 'dia passou' : 'dias passaram' }} da cota</span>
    </div>

    <div class="cartao d-grid gap-sx">
      <span class="consumo-rotulo">Projeção do mês</span>
      <strong class="consumo-numero">{{ emDolar(resumo.mes.projecao) }}</strong>
      <span class="consumo-tom">≈ {{ emReais(resumo.mes.projecao) }} no ritmo dos dias já fechados</span>
    </div>
  </div>
</template>

<style scoped>
.grade-consumo { grid-template-columns: repeat(auto-fit, minmax(176px, 1fr)); }
.grade-consumo > :first-child { grid-column: span 2; }
@media (max-width: 560px) { .grade-consumo > :first-child { grid-column: 1 / -1; } }
.trilho { height: 8px; border-radius: 8px; overflow: hidden; background: rgba(var(--cream-rgb), 0.1); }
.cheio { display: block; height: 100%; border-radius: 8px; background: var(--teal); transition: width 0.3s; }
.cheio.quase { background: var(--gold); }
.cheio.passou { background: var(--erro); }
</style>
