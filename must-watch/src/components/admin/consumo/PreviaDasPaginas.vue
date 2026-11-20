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
import { donoDoIp } from '@/utils/analiseProjeto'

const props = defineProps({ previa: { type: Object, default: null } })

const agentes = computed(() => props.previa?.agentes || [])
const rotas = computed(() => props.previa?.rotas || [])
// o IP com o dono provável (Google, Meta, Microsoft), pelas faixas conhecidas
const ips = computed(() => (props.previa?.ips || []).map(([ip, n]) => ({ ip, n, dono: donoDoIp(ip) })))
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
        <div class="consumo-painel d-grid gap-sx consumo-coluna">
          <span class="consumo-nome">Quem pede</span>
          <GraficoConsumo tipo="rosca" baixo :rotulos="agentes.map(([n]) => n)" :series="[{ valores: agentes.map(([, n]) => n) }]" descricao="Os pedidos da última hora por robô ou navegador" />
        </div>
        <div class="consumo-painel d-grid gap-sx consumo-coluna">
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

      <div class="grade-origem d-grid gap-default">
        <div v-if="previa.ips?.length" class="consumo-painel d-grid gap-sx consumo-coluna">
          <span class="consumo-nome">De onde (IP)</span>
          <table class="tabela-origem">
            <thead>
              <tr><th scope="col">IP</th><th scope="col">De quem</th><th scope="col">Pedidos</th></tr>
            </thead>
            <tbody>
              <tr v-for="ip in ips" :key="ip.ip">
                <td class="consumo-tom consumo-quebra">{{ ip.ip }}</td>
                <td><span v-if="ip.dono" class="selo-dono">{{ ip.dono }}</span><span v-else class="consumo-tom">–</span></td>
                <td class="consumo-valor">{{ numero(ip.n) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="previa.navegadores?.length" class="consumo-painel d-grid gap-sx consumo-coluna">
          <span class="consumo-nome">Quem diz ser navegador, por inteiro</span>
          <ul class="consumo-lista d-grid gap-sx m-0 p-0">
            <li v-for="[ua, n] in previa.navegadores" :key="ua" class="linha-agente d-flex gap-sx">
              <span class="consumo-valor contagem">{{ numero(n) }}</span>
              <span class="consumo-tom consumo-quebra">{{ ua }}</span>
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

<style scoped>
/* o IP é curto: a coluna dele fica estreita e a dos user-agents (longos) ganha o resto */
.grade-origem { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
@media (max-width: 860px) { .grade-origem { grid-template-columns: 1fr; } }
.tabela-origem { width: 100%; border-collapse: collapse; font-size: 0.8125rem; }
.tabela-origem th { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; text-align: left; padding: 0 8px 8px 0; }
.tabela-origem td { padding: 8px 8px 8px 0; border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.tabela-origem th:last-child, .tabela-origem td:last-child { text-align: right; padding-right: 0; }
.selo-dono { padding: 2px 8px; border-radius: var(--raio-pilula); background: rgba(var(--cream-rgb), 0.08); font-size: 0.75rem; }
.linha-agente { align-items: baseline; padding-top: 8px; border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.linha-agente:first-child { padding-top: 0; border-top: 0; }
.contagem { flex: 0 0 48px; text-align: right; }
</style>
