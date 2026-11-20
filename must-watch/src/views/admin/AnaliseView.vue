<script setup>
/*
 * Admin → Análise: de onde vem o consumo do Firestore, em gráficos.
 *   o resumo da cota (o mesmo da Visão geral), as leituras e gravações das últimas 24 h hora a hora,
 *   o mês dia a dia contra a cota grátis, as funções mais chamadas e quem pede a prévia das páginas
 *   (robô, tipo de página, IP e o user-agent inteiro de quem diz ser navegador).
 * Tudo de uma chamada (functions/consumoFirestore.js: Cloud Monitoring e o registro de pedidos do
 * Cloud Run), sem ler o banco. Gráficos: components/admin/consumo/GraficoConsumo.vue (Chart.js).
 */
import { computed } from 'vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import EsqueletoConsumo from '@/components/admin/consumo/EsqueletoConsumo.vue'
import GraficoConsumo from '@/components/admin/consumo/GraficoConsumo.vue'
import ResumoConsumo from '@/components/admin/consumo/ResumoConsumo.vue'
import { useConsumoFirestore } from '@/composables/useConsumoFirestore'
import { hora } from '@/utils/datas'
import { numero } from '@/utils/numeros'
import { COTA_GRATIS, descreverFuncao } from '@/utils/consumoFirestore'

const { resumo, horas, funcoes, previa, carregando, erro, lidoEm, atualizar } = useConsumoFirestore()

const soma = (lista) => lista.reduce((s, x) => s + x.n, 0)
const porHora = computed(() => ({
  rotulos: horas.value.leituras.map((h) => hora(h.inicio)),
  series: [
    { rotulo: 'Leituras', valores: horas.value.leituras.map((h) => h.n), cor: 'teal' },
    { rotulo: 'Gravações', valores: horas.value.gravacoes.map((h) => h.n), cor: 'gold' },
  ],
  leituras: soma(horas.value.leituras),
  gravacoes: soma(horas.value.gravacoes),
}))

// "2026-11-20" → "20/11"
const diaCurto = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
const porDia = computed(() => {
  const dias = resumo.value?.porDia || []
  return {
    rotulos: dias.map((d) => diaCurto(d.dia)),
    series: [{ rotulo: 'Leituras', valores: dias.map((d) => d.leituras), cor: 'teal' }],
    acima: dias.filter((d) => d.leituras > COTA_GRATIS.leituras).length,
  }
})

const topoFuncoes = computed(() => (funcoes.value || []).slice(0, 10))
const graficoFuncoes = computed(() => ({
  rotulos: topoFuncoes.value.map(([nome]) => nome),
  series: [{ rotulo: 'Chamadas', valores: topoFuncoes.value.map(([, n]) => n), cor: 'teal' }],
}))

const agentes = computed(() => previa.value?.agentes || [])
const rotas = computed(() => previa.value?.rotas || [])
// quem diz ser navegador mas pede centenas de páginas por hora é robô disfarçado
const disfarcados = computed(() => agentes.value.filter(([n]) => n.startsWith('navegador')).reduce((s, [, n]) => s + n, 0))
const fracaoDisfarcada = computed(() => (previa.value?.amostra ? disfarcados.value / previa.value.amostra : 0))
</script>

<template>
  <div class="d-grid gap-lg">
    <div class="barra-filtros">
      <span v-if="lidoEm" class="consumo-tom">Lido às {{ hora(lidoEm) }}, com poucos minutos de atraso</span>
      <button class="consumo-link m-l-auto" type="button" :disabled="carregando" @click="atualizar">{{ carregando ? 'Lendo…' : 'Atualizar' }}</button>
    </div>

    <CaixaAviso v-if="erro" tipo="erro" titulo="Não deu para ler o consumo">{{ erro }}</CaixaAviso>
    <EsqueletoConsumo v-else-if="!resumo" completo />

    <template v-else>
      <ResumoConsumo :resumo="resumo" />

      <section class="cartao d-grid gap-default" aria-labelledby="analise-horas">
        <div class="d-flex align-center justify-between gap-sx flex-wrap">
          <h2 id="analise-horas" class="m-0">Últimas 24 horas</h2>
          <span class="consumo-tom">{{ numero(porHora.leituras) }} leituras · {{ numero(porHora.gravacoes) }} gravações</span>
        </div>
        <GraficoConsumo
          :rotulos="porHora.rotulos"
          :series="porHora.series"
          :descricao="`Leituras e gravações por hora nas últimas 24 horas: ${numero(porHora.leituras)} leituras e ${numero(porHora.gravacoes)} gravações`"
        />
        <span class="consumo-tom">Espalhado pela madrugada: robôs de busca. Pico entre 5h30 e 6h20: as rotinas diárias. Gravações altas: importação em lote.</span>
      </section>

      <div class="grade-analise d-grid gap-default">
        <section class="cartao d-grid gap-default" aria-labelledby="analise-mes">
          <div class="d-flex align-center justify-between gap-sx flex-wrap">
            <h2 id="analise-mes" class="m-0">O mês, dia a dia</h2>
            <span class="consumo-tom">{{ porDia.acima }} {{ porDia.acima === 1 ? 'dia passou' : 'dias passaram' }} da cota de leituras</span>
          </div>
          <GraficoConsumo
            :rotulos="porDia.rotulos"
            :series="porDia.series"
            :referencia="{ valor: COTA_GRATIS.leituras, rotulo: 'Cota grátis' }"
            descricao="Leituras por dia no mês, com a linha da cota grátis"
          />
        </section>

        <section class="cartao d-grid gap-default" aria-labelledby="analise-funcoes">
          <h2 id="analise-funcoes" class="m-0">Funções mais chamadas (24 h)</h2>
          <CaixaAviso v-if="!funcoes" tipo="atencao">A conta de serviço das funções precisa do papel "Monitoring Viewer" para listar as chamadas.</CaixaAviso>
          <EstadoVazio v-else-if="!topoFuncoes.length" compacto titulo="Nenhuma função rodou" />
          <template v-else>
            <GraficoConsumo :rotulos="graficoFuncoes.rotulos" :series="graficoFuncoes.series" deitado descricao="Chamadas de cada função nas últimas 24 horas" />
            <ul class="consumo-lista d-grid gap-sx m-0 p-0">
              <li v-for="[nome, n] in topoFuncoes.filter(([f]) => descreverFuncao(f))" :key="nome" class="d-flex justify-between gap-sx">
                <span class="consumo-tom"><strong>{{ nome }}</strong>: {{ descreverFuncao(nome) }}</span>
                <span class="consumo-valor">{{ numero(n) }}</span>
              </li>
            </ul>
          </template>
        </section>
      </div>

      <section class="cartao d-grid gap-default" aria-labelledby="analise-previa">
        <div class="d-flex align-center justify-between gap-sx flex-wrap">
          <h2 id="analise-previa" class="m-0">Prévia das páginas: quem pede (última hora)</h2>
          <span v-if="previa?.amostra" class="consumo-tom">{{ numero(previa.amostra) }} pedidos{{ previa.amostra >= 1000 ? ' (os últimos mil)' : '' }}</span>
        </div>
        <CaixaAviso v-if="previa?.erro" tipo="atencao">Sem o registro de pedidos: {{ previa.erro }}</CaixaAviso>
        <EstadoVazio v-else-if="!previa?.amostra" compacto titulo="Nenhum pedido na última hora" />
        <template v-else>
          <CaixaAviso v-if="fracaoDisfarcada > 0.5" tipo="atencao" titulo="Robô disfarçado de navegador">
            {{ numero(disfarcados) }} dos {{ numero(previa.amostra) }} pedidos dizem ser um navegador. Uma pessoa não abre tantas páginas
            numa hora: veja o IP e o user-agent abaixo.
          </CaixaAviso>
          <div class="grade-analise d-grid gap-default">
            <div class="d-grid gap-sx coluna-analise">
              <span class="consumo-nome">Quem pede</span>
              <GraficoConsumo tipo="rosca" baixo :rotulos="agentes.map(([n]) => n)" :series="[{ valores: agentes.map(([, n]) => n) }]" descricao="Os pedidos da última hora por robô ou navegador" />
            </div>
            <div class="d-grid gap-sx coluna-analise">
              <span class="consumo-nome">Quais páginas</span>
              <GraficoConsumo
                deitado
                baixo
                :rotulos="rotas.map(([n]) => n)"
                :series="[{ rotulo: 'Pedidos', valores: rotas.map(([, n]) => n), cor: 'gold' }]"
                descricao="Os pedidos da última hora por tipo de página"
              />
            </div>
          </div>

          <div class="grade-analise d-grid gap-default">
            <div v-if="previa.ips?.length" class="d-grid gap-sx coluna-analise">
              <span class="consumo-nome">De onde (IP)</span>
              <ul class="consumo-lista d-grid gap-sx m-0 p-0">
                <li v-for="[ip, n] in previa.ips" :key="ip" class="d-flex justify-between gap-sx">
                  <span class="consumo-tom consumo-quebra">{{ ip }}</span><span class="consumo-valor">{{ numero(n) }}</span>
                </li>
              </ul>
            </div>
            <div v-if="previa.navegadores?.length" class="d-grid gap-sx coluna-analise">
              <span class="consumo-nome">Os navegadores, por inteiro</span>
              <ul class="consumo-lista d-grid gap-sx m-0 p-0">
                <li v-for="[ua, n] in previa.navegadores" :key="ua" class="d-flex justify-between gap-sx">
                  <span class="consumo-tom consumo-quebra">{{ ua }}</span><span class="consumo-valor">{{ numero(n) }}</span>
                </li>
              </ul>
            </div>
          </div>

          <details>
            <summary class="consumo-tom">Os últimos pedidos</summary>
            <ul class="consumo-lista d-grid gap-sx m-0 p-0 m-t-sx">
              <li v-for="(e, i) in previa.exemplos" :key="i" class="consumo-tom consumo-quebra">{{ e }}</li>
            </ul>
          </details>
        </template>
      </section>
    </template>
  </div>
</template>

<style scoped>
.grade-analise { grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); }
.coluna-analise { align-content: start; }
</style>
