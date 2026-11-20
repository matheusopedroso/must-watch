<script setup>
/*
 * Admin → Visão geral → "Consumo do Firestore": o resumo do projeto inteiro (todos os usuários, as
 * rotinas e os seus lotes) — hoje contra a cota grátis, o excedente e a projeção do mês — e o
 * caminho para a Análise (as horas, o mês, as funções e quem pede as páginas, em gráficos).
 * Vem das métricas oficiais (composables/useConsumoFirestore.js): não gasta leitura do banco.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import EsqueletoConsumo from '@/components/admin/consumo/EsqueletoConsumo.vue'
import ResumoConsumo from '@/components/admin/consumo/ResumoConsumo.vue'
import { useConsumoFirestore } from '@/composables/useConsumoFirestore'
import { hora } from '@/utils/datas'

const { resumo, carregando, erro, lidoEm, atualizar } = useConsumoFirestore()
</script>

<template>
  <section class="d-grid gap-sx" aria-labelledby="consumo-firestore">
    <div class="barra-filtros">
      <h2 id="consumo-firestore" class="grupo-titulo">Consumo do Firestore</h2>
      <span v-if="lidoEm" class="consumo-tom">às {{ hora(lidoEm) }}</span>
      <RouterLink :to="{ name: 'analise' }" class="consumo-link m-l-auto">Ver análise</RouterLink>
      <button class="consumo-link" type="button" :disabled="carregando" @click="atualizar">{{ carregando ? 'Lendo…' : 'Atualizar' }}</button>
    </div>

    <CaixaAviso v-if="erro" tipo="erro">{{ erro }}</CaixaAviso>
    <EsqueletoConsumo v-else-if="!resumo" />
    <ResumoConsumo v-else :resumo="resumo" />
    <p v-if="resumo" class="consumo-tom m-0">
      O projeto inteiro (todos os usuários, rotinas e lotes), com poucos minutos de atraso. Estimativa pelos preços padrão;
      a fatura do Google Cloud é que manda. Dólar a R$ 5,40, só para a ordem de grandeza.
    </p>
  </section>
</template>
