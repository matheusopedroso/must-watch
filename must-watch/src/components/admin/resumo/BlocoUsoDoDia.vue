<script setup>
/*
 * O bloco "Hoje neste navegador" do resumo lateral das ferramentas do admin: leituras e gravações
 * deste navegador contra a franquia grátis (services/contadorFirestore.js) e onde a ferramenta pausa.
 * Estilo: assets/components/_resumo-lateral.scss.
 */
import { computed } from 'vue'
import { usoDoDia } from '@/services/contadorFirestore'
import { FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS, LIMITE_DA_IMPORTACAO, LIMITE_LEITURAS_DA_AUTOMACAO, proximaRenovacao } from '@/utils/franquiaDiaria'
import { hora } from '@/utils/datas'
import { numeroRedondo } from '@/utils/numeros'

const renova = computed(() => hora(proximaRenovacao()))
const pct = (n, total) => Math.min(100, Math.round((Number(n) / total) * 100))
const leituras = computed(() => usoDoDia.value.leituras)
const gravacoes = computed(() => usoDoDia.value.gravacoes)
</script>

<template>
  <section class="bloco-resumo">
    <h3 class="titulo-bloco">Hoje neste navegador</h3>
    <div class="medidor">
      <div class="d-flex justify-between"><span>Leituras</span><b>{{ numeroRedondo(leituras) }} / {{ numeroRedondo(FRANQUIA_LEITURAS) }}</b></div>
      <div class="barra-progresso" :class="{ alto: leituras >= LIMITE_LEITURAS_DA_AUTOMACAO }" role="progressbar" aria-label="Leituras de hoje" :aria-valuenow="pct(leituras, FRANQUIA_LEITURAS)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${pct(leituras, FRANQUIA_LEITURAS)}%` }"></span></div>
    </div>
    <div class="medidor">
      <div class="d-flex justify-between"><span>Gravações</span><b>{{ numeroRedondo(gravacoes) }} / {{ numeroRedondo(FRANQUIA_GRAVACOES) }}</b></div>
      <div class="barra-progresso" :class="{ alto: gravacoes >= LIMITE_DA_IMPORTACAO }" role="progressbar" aria-label="Gravações de hoje" :aria-valuenow="pct(gravacoes, FRANQUIA_GRAVACOES)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${pct(gravacoes, FRANQUIA_GRAVACOES)}%` }"></span></div>
    </div>
    <p class="miudo">
      As ferramentas pausam em {{ numeroRedondo(LIMITE_LEITURAS_DA_AUTOMACAO) }} leituras ou {{ numeroRedondo(LIMITE_DA_IMPORTACAO) }} gravações.
      Renova às {{ renova }}. O uso das pessoas e das rotinas não entra aqui.
    </p>
  </section>
</template>
