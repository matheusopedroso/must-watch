<script setup>
/*
 * Admin → Análise → "Storage": o espaço ocupado (fotos, amostras de voz, imagens da Agenda) e o
 * download dos últimos 30 dias, contra a referência grátis (aproximada) do Cloud Storage.
 * Dados: functions/analiseProjeto.js → storage; contas: utils/analiseProjeto.js.
 */
import { computed } from 'vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import GraficoConsumo from '@/components/admin/consumo/GraficoConsumo.vue'
import { dataNumerica } from '@/utils/datas'
import { numero, tamanho } from '@/utils/numeros'
import { COTA_STORAGE, resumoDoStorage } from '@/utils/analiseProjeto'

const props = defineProps({ storage: { type: Object, default: null } })

const r = computed(() => resumoDoStorage(props.storage || {}))
const MB = 1024 ** 2
const linhas = computed(() => [
  { id: 'espaco', rotulo: 'Ocupado', n: r.value.bytes, cota: COTA_STORAGE.bytes, f: r.value.fracaoEspaco },
  { id: 'download', rotulo: 'Baixado em 30 dias', n: r.value.mes, cota: COTA_STORAGE.downloadMes, f: r.value.fracaoDownload },
].map((l) => ({ ...l, pct: Math.min(100, Math.round(l.f * 100)), passou: l.f > 1, quase: l.f > 0.8 && l.f <= 1 })))
const grafico = computed(() => ({
  rotulos: r.value.porDia.map((d) => dataNumerica(d.fim - 1).slice(0, 5)),
  series: [{ rotulo: 'Baixado (MB)', valores: r.value.porDia.map((d) => Math.round(d.bytes / MB)), cor: 'gold' }],
}))
</script>

<template>
  <section class="cartao d-grid gap-default" aria-labelledby="analise-storage">
    <div class="d-flex align-center justify-between gap-sx flex-wrap">
      <h2 id="analise-storage" class="m-0">Storage</h2>
      <span v-if="r.objetos !== null" class="consumo-tom">{{ numero(r.objetos) }} arquivos</span>
    </div>
    <CaixaAviso v-if="storage?.erro" tipo="atencao">Sem as métricas do Storage: {{ storage.erro }}</CaixaAviso>
    <template v-else-if="storage">
      <div v-for="l in linhas" :key="l.id" class="d-grid gap-sx">
        <div class="d-flex align-center justify-between gap-sx">
          <span class="consumo-nome">{{ l.rotulo }}</span>
          <span class="consumo-valor" :class="{ passou: l.passou, quase: l.quase }">{{ tamanho(l.n) }} <small>de {{ tamanho(l.cota) }}</small></span>
        </div>
        <div class="consumo-trilho" role="img" :aria-label="`${l.rotulo}: ${tamanho(l.n)} de ${tamanho(l.cota)} grátis`">
          <span class="cheio" :class="{ passou: l.passou, quase: l.quase }" :style="{ width: `${l.pct}%` }" />
        </div>
      </div>
      <GraficoConsumo
        v-if="r.porDia.length"
        baixo
        :rotulos="grafico.rotulos"
        :series="grafico.series"
        descricao="Megabytes baixados do Storage por dia nos últimos 30 dias"
      />
      <span class="consumo-tom">Referência grátis aproximada do Cloud Storage: 5 GB guardados e 100 GB baixados por mês. A fatura é que manda.</span>
    </template>
  </section>
</template>
