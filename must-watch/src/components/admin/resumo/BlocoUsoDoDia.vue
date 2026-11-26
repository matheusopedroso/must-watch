<script setup>
/*
 * O bloco "Hoje no projeto" do resumo lateral das ferramentas do admin: leituras, gravações e exclusões
 * de HOJE NO PROJETO INTEIRO (services/usoReal.js: o Cloud Monitoring, relido de 5 em 5 min, + o que
 * este navegador fez depois) contra a franquia grátis, e onde as ferramentas pausam.
 * Estilo: assets/components/_resumo-lateral.scss.
 */
import { computed } from 'vue'
import { usarUsoReal } from '@/services/usoReal'
import {
  FRANQUIA_EXCLUSOES, FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS,
  LIMITE_DA_IMPORTACAO, LIMITE_EXCLUSOES_DA_AUTOMACAO, LIMITE_LEITURAS_DA_AUTOMACAO, proximaRenovacao,
} from '@/utils/franquiaDiaria'
import { hora } from '@/utils/datas'
import { numeroRedondo } from '@/utils/numeros'

const { uso, consultando, atualizar } = usarUsoReal()
const renova = computed(() => hora(proximaRenovacao()))
const pct = (n, total) => Math.min(100, Math.round((Number(n) / total) * 100))
const medidores = computed(() => [
  { rotulo: 'Leituras', n: uso.value.leituras, cota: FRANQUIA_LEITURAS, pausa: LIMITE_LEITURAS_DA_AUTOMACAO },
  { rotulo: 'Gravações', n: uso.value.gravacoes, cota: FRANQUIA_GRAVACOES, pausa: LIMITE_DA_IMPORTACAO },
  { rotulo: 'Exclusões', n: uso.value.exclusoes, cota: FRANQUIA_EXCLUSOES, pausa: LIMITE_EXCLUSOES_DA_AUTOMACAO },
])
</script>

<template>
  <section class="bloco-resumo">
    <div class="d-flex align-center justify-between gap-sx">
      <h3 class="titulo-bloco">Hoje no projeto</h3>
      <button class="pilula" type="button" :disabled="consultando" :aria-busy="consultando" title="Ler de novo o Cloud Monitoring" @click="atualizar">
        {{ consultando ? 'Lendo…' : 'Atualizar' }}
      </button>
    </div>
    <div v-for="m in medidores" :key="m.rotulo" class="medidor">
      <div class="d-flex justify-between"><span>{{ m.rotulo }}</span><b>{{ uso.real ? '' : '~' }}{{ numeroRedondo(m.n) }} / {{ numeroRedondo(m.cota) }}</b></div>
      <div class="barra-progresso" :class="{ alto: m.n >= m.pausa }" role="progressbar" :aria-label="`${m.rotulo} de hoje`" :aria-valuenow="pct(m.n, m.cota)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${pct(m.n, m.cota)}%` }"></span></div>
    </div>
    <p class="miudo">
      <template v-if="uso.real">Cloud Monitoring às {{ hora(uso.lidoEm) }} (alguns minutos de atraso) + o que este navegador fez depois.</template>
      <template v-else>Estimativa deste navegador, até o Monitoring responder.</template>
      As ferramentas pausam em {{ numeroRedondo(LIMITE_DA_IMPORTACAO) }} gravações, {{ numeroRedondo(LIMITE_LEITURAS_DA_AUTOMACAO) }} leituras
      ou {{ numeroRedondo(LIMITE_EXCLUSOES_DA_AUTOMACAO) }} exclusões. Renova às {{ renova }}.
    </p>
  </section>
</template>
