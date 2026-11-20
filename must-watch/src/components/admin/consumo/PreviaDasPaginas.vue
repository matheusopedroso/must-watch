<script setup>
/*
 * Admin → Análise → "Prévia das páginas": quem pediu as páginas públicas na última hora (o robô
 * pelo nome, ou "navegador"), quais tipos de página, de que IP, e o user-agent inteiro de quem diz
 * ser navegador (robô disfarçado aparece aqui). Vem de functions/consumoFirestore.js → pedidosDaPrevia.
 */
import { computed } from 'vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import GraficoConsumo from '@/components/admin/consumo/GraficoConsumo.vue'
import { numero } from '@/utils/numeros'

const props = defineProps({ previa: { type: Object, default: null } })

const agentes = computed(() => props.previa?.agentes || [])
const rotas = computed(() => props.previa?.rotas || [])
// quem diz ser navegador mas pede centenas de páginas por hora é robô disfarçado
const disfarcados = computed(() => agentes.value.filter(([n]) => n.startsWith('navegador')).reduce((s, [, n]) => s + n, 0))
const fracaoDisfarcada = computed(() => (props.previa?.amostra ? disfarcados.value / props.previa.amostra : 0))
</script>

<template>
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
      <div class="consumo-grade-dupla d-grid gap-default">
        <div class="d-grid gap-sx consumo-coluna">
          <span class="consumo-nome">Quem pede</span>
          <GraficoConsumo tipo="rosca" baixo :rotulos="agentes.map(([n]) => n)" :series="[{ valores: agentes.map(([, n]) => n) }]" descricao="Os pedidos da última hora por robô ou navegador" />
        </div>
        <div class="d-grid gap-sx consumo-coluna">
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

      <div class="consumo-grade-dupla d-grid gap-default">
        <div v-if="previa.ips?.length" class="d-grid gap-sx consumo-coluna">
          <span class="consumo-nome">De onde (IP)</span>
          <ul class="consumo-lista d-grid gap-sx m-0 p-0">
            <li v-for="[ip, n] in previa.ips" :key="ip" class="d-flex justify-between gap-sx">
              <span class="consumo-tom consumo-quebra">{{ ip }}</span><span class="consumo-valor">{{ numero(n) }}</span>
            </li>
          </ul>
        </div>
        <div v-if="previa.navegadores?.length" class="d-grid gap-sx consumo-coluna">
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

