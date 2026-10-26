<script setup>
/*
 * Uma nota com o ícone de estrela na frente: <NotaEstrela>8.4</NotaEstrela>.
 * Substitui o caractere ★, que vinha de outra fonte e descia da linha do texto. Fica em linha
 * (sem flex) para funcionar no meio de frases; a cor e o tamanho vêm de quem usa (a estrela
 * acompanha a letra: 1em, na cor do texto).
 */
import IconeApp from '@/components/IconeApp.vue'
</script>

<template>
  <span class="nota-estrela"><IconeApp nome="estrela" /><slot /></span>
</template>

<style scoped>
.nota-estrela { white-space: nowrap; }
.nota-estrela svg {
  width: 1em;
  height: 1em;
  margin-right: 4px;
  vertical-align: -0.125em;
  fill: currentColor;
  stroke: none;
}
</style>
