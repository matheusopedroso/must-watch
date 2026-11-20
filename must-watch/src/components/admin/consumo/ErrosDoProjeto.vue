<script setup>
/*
 * Admin → Análise → "Erros (24 h)": as mensagens de erro mais repetidas das funções (o registro do
 * Cloud Run, severidade ERROR ou pior), juntando as que só mudam um número. Dados:
 * functions/analiseProjeto.js → erros.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { hora } from '@/utils/datas'
import { numero } from '@/utils/numeros'

defineProps({ erros: { type: [Array, Object], default: null } })
</script>

<template>
  <section class="cartao d-grid gap-default" aria-labelledby="analise-erros">
    <h2 id="analise-erros" class="m-0">Erros (24 h)</h2>
    <CaixaAviso v-if="erros?.erro" tipo="atencao">Sem o registro de erros: {{ erros.erro }}</CaixaAviso>
    <EstadoVazio v-else-if="!erros?.length" compacto titulo="Nenhum erro nas últimas 24 horas ✓" />
    <ul v-else class="consumo-lista d-grid gap-sx m-0 p-0">
      <li v-for="e in erros" :key="`${e.funcao}|${e.mensagem}`" class="linha-erro d-flex justify-between gap-default">
        <span class="d-grid consumo-quebra">
          <span class="consumo-nome">{{ e.funcao }}</span>
          <span class="consumo-tom consumo-quebra">{{ e.mensagem }}</span>
        </span>
        <span class="d-grid justify-items-end">
          <span class="consumo-valor passou">{{ numero(e.n) }}×</span>
          <span v-if="e.ultima" class="consumo-tom">às {{ hora(e.ultima) }}</span>
        </span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.linha-erro { padding-bottom: 8px; border-bottom: 1px solid rgba(var(--cream-rgb), 0.06); }
.linha-erro:last-child { padding-bottom: 0; border-bottom: 0; }
.justify-items-end { justify-items: end; text-align: right; white-space: nowrap; }
</style>
