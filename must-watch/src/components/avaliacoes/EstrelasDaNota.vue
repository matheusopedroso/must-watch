<script setup>
/*
 * Mostra estrelas, de meia a 5: <EstrelasDaNota :valor="3.5" />. A nota guardada (0 a 10) vira
 * estrelas com notaEmEstrelas (utils/listaAvaliacoes.js). O desenho: assets/components/_estrelas.scss.
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { estrelasComVirgula, estrelasDe } from '@/utils/listaAvaliacoes'

const props = defineProps({ valor: { type: Number, default: 0 } })
const estados = computed(() => estrelasDe(props.valor))
</script>

<template>
  <span class="estrelas" role="img" :aria-label="`${estrelasComVirgula(valor)} de 5 estrelas`">
    <span v-for="(e, i) in estados" :key="i" class="estrela" :class="e">
      <IconeApp nome="estrela" class="estrela-fundo" />
      <span class="estrela-cheio"><IconeApp nome="estrela" /></span>
    </span>
  </span>
</template>
