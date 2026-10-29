<script setup>
/*
 * A nota de 0 a 10 em 5 estrelas, com meia estrela: <EstrelasDaNota :nota="7" />.
 * As estrelas acompanham o tamanho da letra (1em) e são douradas; a nota em número fica com
 * quem usa (o leitor de tela recebe "Nota 7 de 10").
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { estrelasDaNota } from '@/utils/listaAvaliacoes'

const props = defineProps({ nota: { type: Number, default: 0 } })
const estrelas = computed(() => estrelasDaNota(props.nota))
</script>

<template>
  <span class="estrelas-nota d-inline-flex align-center" role="img" :aria-label="`Nota ${nota} de 10`">
    <span v-for="(e, i) in estrelas" :key="i" class="estrela" :class="e">
      <IconeApp nome="estrela" class="fundo" />
      <span class="cheio"><IconeApp nome="estrela" /></span>
    </span>
  </span>
</template>

<style scoped>
.estrelas-nota { gap: 2px; line-height: 1; }
/* cada estrela: a apagada embaixo e a dourada por cima, cortada em 0, 50% ou 100% */
.estrela { position: relative; display: inline-block; width: 1em; height: 1em; }
.estrela svg { display: block; width: 1em; height: 1em; fill: currentColor; stroke: none; }
.fundo { color: rgba(var(--cream-rgb), 0.18); }
.cheio { position: absolute; inset: 0; width: 0; overflow: hidden; color: var(--gold); }
.meia .cheio { width: 50%; }
.cheia .cheio { width: 100%; }
</style>
