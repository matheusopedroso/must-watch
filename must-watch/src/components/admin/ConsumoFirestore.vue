<script setup>
/*
 * Admin → Visão geral → "Consumo do Firestore": o projeto inteiro (todos os usuários, as rotinas
 * e os seus lotes), não só este navegador — hoje contra a cota grátis, o excedente em dinheiro e
 * a projeção do mês. Vem das métricas oficiais (functions/consumoFirestore.js), com poucos minutos
 * de atraso, e não gasta leitura do banco. Lê ao abrir a Visão geral e no "Atualizar".
 * Contas e preços: utils/consumoFirestore.js (estimativa; a fatura é que manda).
 */
import Carregando from '@/components/Carregando.vue'
import { computed, onMounted, ref } from 'vue'
import { lerConsumoFirestore } from '@/repositorios/consumoFirestore'
import { hora } from '@/utils/datas'
import { numero } from '@/utils/numeros'
import {
  COTA_GRATIS, TIPOS, emDolar, emReais, fracaoDaCota, inicioDoMesDaCota, resumoDoConsumo,
} from '@/utils/consumoFirestore'

const ROTULOS = { leituras: 'Leituras', gravacoes: 'Gravações', exclusoes: 'Exclusões' }

const resumo = ref(null)
const carregando = ref(false)
const erro = ref('')
const lidoEm = ref(0)
async function atualizar() {
  if (carregando.value) return
  carregando.value = true
  erro.value = ''
  try {
    const agora = Date.now()
    const pontos = await lerConsumoFirestore(inicioDoMesDaCota(agora))
    resumo.value = resumoDoConsumo(pontos, pontos?.ate || agora)
    lidoEm.value = agora
  } catch (e) {
    erro.value = e?.message || 'Não deu para ler o consumo agora.'
  } finally {
    carregando.value = false
  }
}
onMounted(atualizar)

const linhas = computed(() => TIPOS.map((t) => {
  const n = resumo.value?.hoje?.[t] || 0
  const f = fracaoDaCota(t, n)
  return { tipo: t, rotulo: ROTULOS[t], n, cota: COTA_GRATIS[t], pct: Math.min(100, Math.round(f * 100)), passou: f > 1, quase: f > 0.8 && f <= 1 }
}))
// os dias do mês que passaram da cota (o que de fato vira cobrança)
const diasPagos = computed(() => (resumo.value?.porDia || []).filter((d) => d.custo > 0).length)
</script>

<template>
  <section class="d-grid gap-sx" aria-labelledby="consumo-firestore">
    <div class="barra-filtros">
      <h2 id="consumo-firestore" class="grupo-titulo">Consumo do Firestore</h2>
      <span v-if="lidoEm" class="atualizado">às {{ hora(lidoEm) }}</span>
      <button class="link-atualizar m-l-auto" type="button" :disabled="carregando" @click="atualizar">{{ carregando ? 'Lendo…' : 'Atualizar' }}</button>
    </div>

    <p v-if="erro" class="vazio-lista">{{ erro }}</p>
    <Carregando v-else-if="!resumo" texto="Carregando…" />
    <div v-else class="grade-consumo d-grid gap-sx">
      <div class="cartao d-grid gap-default">
        <span class="rotulo">Hoje, contra a cota grátis</span>
        <div v-for="l in linhas" :key="l.tipo" class="d-grid gap-sx">
          <div class="d-flex align-center justify-between gap-sx">
            <span class="nome-linha">{{ l.rotulo }}</span>
            <span class="valor-linha" :class="{ passou: l.passou, quase: l.quase }">{{ numero(l.n) }} <small>de {{ numero(l.cota) }}</small></span>
          </div>
          <div class="trilho" role="img" :aria-label="`${l.rotulo}: ${numero(l.n)} de ${numero(l.cota)} grátis`">
            <span class="cheio" :class="{ passou: l.passou, quase: l.quase }" :style="{ width: `${l.pct}%` }" />
          </div>
        </div>
        <span class="tom">A cota volta às {{ hora(resumo.hoje.vira) }} (meia-noite do Pacífico).</span>
      </div>

      <div class="cartao d-grid gap-sx">
        <span class="rotulo">Excedente de hoje</span>
        <strong class="numero">{{ emDolar(resumo.hoje.custo) }}</strong>
        <span class="tom">≈ {{ emReais(resumo.hoje.custo) }}{{ resumo.hoje.custo ? '' : ' · dentro da cota' }}</span>
      </div>

      <div class="cartao d-grid gap-sx">
        <span class="rotulo">No mês até agora</span>
        <strong class="numero">{{ emDolar(resumo.mes.custo) }}</strong>
        <span class="tom">≈ {{ emReais(resumo.mes.custo) }} · {{ diasPagos }} {{ diasPagos === 1 ? 'dia passou' : 'dias passaram' }} da cota</span>
      </div>

      <div class="cartao d-grid gap-sx">
        <span class="rotulo">Projeção do mês</span>
        <strong class="numero">{{ emDolar(resumo.mes.projecao) }}</strong>
        <span class="tom">≈ {{ emReais(resumo.mes.projecao) }} no ritmo dos dias já fechados</span>
      </div>
    </div>
    <p v-if="resumo" class="nota m-0">
      O projeto inteiro (todos os usuários, rotinas e lotes), com poucos minutos de atraso. Estimativa pelos preços padrão;
      a fatura do Google Cloud é que manda. Dólar a R$ 5,40, só para a ordem de grandeza.
    </p>
  </section>
</template>

<style scoped>
.grade-consumo { grid-template-columns: repeat(auto-fit, minmax(176px, 1fr)); }
.grade-consumo > :first-child { grid-column: span 2; }
@media (max-width: 560px) { .grade-consumo > :first-child { grid-column: 1 / -1; } }
.rotulo { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; }
.numero { font-family: var(--display); font-size: 2rem; line-height: 1; }
.tom, .nota { color: var(--muted); font-size: var(--texto-min); }
.atualizado { color: var(--muted); font-size: var(--texto-min); }
.link-atualizar { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.75rem; text-decoration: underline; cursor: pointer; }
.nome-linha { font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.valor-linha { font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
.valor-linha small { color: var(--muted); }
.valor-linha.quase { color: var(--gold); }
.valor-linha.passou { color: var(--erro); }
.trilho { height: 8px; border-radius: 8px; overflow: hidden; background: rgba(var(--cream-rgb), 0.1); }
.cheio { display: block; height: 100%; border-radius: 8px; background: var(--teal); transition: width 0.3s; }
.cheio.quase { background: var(--gold); }
.cheio.passou { background: var(--erro); }
</style>
