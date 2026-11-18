<script setup>
/*
 * O "carregando" do app quando ainda não há o que mostrar: o giro (_carregando.scss) e o que está
 * acontecendo ("Procurando os dubladores…"). Era um texto solto em cada tela, cada um de um jeito.
 *   <Carregando v-if="buscando" texto="Buscando…" />
 *   em-linha: dentro de uma linha de texto ou embaixo de um campo (sem margem, do tamanho da letra)
 * Lista que vai ganhar cartões usa o esqueleto (_esqueleto.scss); botão ocupado, aria-busy.
 */
defineProps({
  texto: { type: String, default: 'Carregando…' },
  emLinha: { type: Boolean, default: false },
})
</script>

<template>
  <component :is="emLinha ? 'span' : 'div'" class="carregando-texto align-center gap-sx" :class="emLinha ? 'd-inline-flex' : 'd-flex'" role="status" aria-live="polite">
    <span class="giro" aria-hidden="true" />
    <span>{{ texto }}</span>
  </component>
</template>

<style scoped lang="scss">
.carregando-texto { color: var(--muted); font-size: 0.8125rem; line-height: 1.5; }
div.carregando-texto { padding: 8px 0; }
span.carregando-texto { font-size: var(--texto-min); }
.giro { color: var(--gold); }
</style>
