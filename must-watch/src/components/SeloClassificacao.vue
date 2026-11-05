<script setup>
/*
 * O selo da classificação indicativa ("16"), com o significado para o leitor de tela e na dica
 * ("Não recomendado para menores de 16 anos"; utils/classificacao.js). O visual: assets/components/_classificacao.scss.
 *   <SeloClassificacao codigo="16" />
 *   contorno  sem as cores (o topo das páginas, onde fica ao lado dos outros dados)
 */
import '@/assets/components/_classificacao.scss'
import { computed } from 'vue'
import { SIGNIFICADO_CLASSIFICACAO } from '@/utils/classificacao'

const props = defineProps({
  codigo: { type: [String, Number], required: true },
  contorno: { type: Boolean, default: false },
})
const significado = computed(() => SIGNIFICADO_CLASSIFICACAO[props.codigo] || `Classificação ${props.codigo}`)
</script>

<template>
  <span class="classif" :class="contorno ? '' : `c-${codigo}`" :title="significado">
    <span aria-hidden="true">{{ codigo }}</span>
    <span class="so-leitor">{{ significado }}</span>
  </span>
</template>
