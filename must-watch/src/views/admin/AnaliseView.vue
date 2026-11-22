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
import ErrosDoProjeto from '@/components/admin/consumo/ErrosDoProjeto.vue'
import EsqueletoConsumo from '@/components/admin/consumo/EsqueletoConsumo.vue'
import FreioDeCusto from '@/components/admin/consumo/FreioDeCusto.vue'
import FuncoesDoProjeto from '@/components/admin/consumo/FuncoesDoProjeto.vue'
import GraficoConsumo from '@/components/admin/consumo/GraficoConsumo.vue'
import PreviaDasPaginas from '@/components/admin/consumo/PreviaDasPaginas.vue'
import ResumoConsumo from '@/components/admin/consumo/ResumoConsumo.vue'
import StorageDoProjeto from '@/components/admin/consumo/StorageDoProjeto.vue'
import { useAnaliseProjeto } from '@/composables/useAnaliseProjeto'
import { useConsumoFirestore } from '@/composables/useConsumoFirestore'
import { useFreioDeCusto } from '@/composables/useFreioDeCusto'
import { useUiStore } from '@/stores/ui'
import { baixarArquivo } from '@/utils/baixarArquivo'
import { montarExportacao, nomeDaExportacao } from '@/utils/exportarAnalise'
import { hora } from '@/utils/datas'
import { numero } from '@/utils/numeros'
import { COTA_GRATIS } from '@/utils/consumoFirestore'

// duas chamadas em paralelo: o Firestore (a cota, as horas, a prévia) e o resto (funções, erros, Storage)
const consumo = useConsumoFirestore({ detalhe: true })
const { resumo, horas, previa, erro, lidoEm } = consumo
const projeto = useAnaliseProjeto()
const { dados: analise, erro: erroAnalise } = projeto
const carregando = computed(() => consumo.carregando.value || projeto.carregando.value)
const freio = useFreioDeCusto()
const atualizar = () => Promise.all([consumo.atualizar(), projeto.atualizar(), freio.ler()])

// "Exportar": tudo o que a tela mostra num JSON (utils/exportarAnalise.js), para mandar de uma vez
const ui = useUiStore()
async function exportar() {
  const agora = Date.now()
  const dados = montarExportacao({ resumo: resumo.value, horas: horas.value, previa: previa.value, analise: analise.value, freio: freio.freio.value, agora })
  const nome = nomeDaExportacao(agora)
  try {
    const jeito = await baixarArquivo(JSON.stringify(dados, null, 2), nome, 'application/json', { titulo: 'Análise do Must Watch' })
    if (jeito === 'baixado') ui.avisar(`${nome} baixado ✓`)
  } catch {
    ui.avisar('Não deu para exportar agora. Tente de novo.', { icone: 'aviso' })
  }
}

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

</script>

<template>
  <div class="d-grid gap-lg">
    <div class="barra-filtros">
      <span v-if="lidoEm" class="consumo-tom">Lido às {{ hora(lidoEm) }}, com poucos minutos de atraso</span>
      <button class="consumo-link m-l-auto" type="button" :disabled="!resumo" @click="exportar">Exportar</button>
      <button class="consumo-link" type="button" :disabled="carregando" @click="atualizar">{{ carregando ? 'Lendo…' : 'Atualizar' }}</button>
    </div>

    <CaixaAviso v-if="erro" tipo="erro" titulo="Não deu para ler o consumo">{{ erro }}</CaixaAviso>
    <EsqueletoConsumo v-else-if="!resumo" completo />

    <template v-else>
      <ResumoConsumo :resumo="resumo" />
      <FreioDeCusto :controle="freio" />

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

      <div class="consumo-grade-dupla d-grid gap-default">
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

        <StorageDoProjeto v-if="analise" :storage="analise.storage" />
        <div v-else-if="!erroAnalise" class="cartao" aria-busy="true" aria-label="Carregando o Storage"><span class="esqueleto radius-sx consumo-grafico d-block" /></div>
      </div>

      <CaixaAviso v-if="erroAnalise" tipo="atencao" titulo="Não deu para ler as funções e o Storage">{{ erroAnalise }}</CaixaAviso>
      <template v-else-if="analise">
        <FuncoesDoProjeto :funcoes="analise.funcoes" />
        <ErrosDoProjeto :erros="analise.erros" />
      </template>
      <div v-else class="cartao" aria-busy="true" aria-label="Carregando as funções"><span class="esqueleto radius-sx consumo-grafico d-block" /></div>

      <PreviaDasPaginas :previa="previa" />
    </template>
  </div>
</template>

