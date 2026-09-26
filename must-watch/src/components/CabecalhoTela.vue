<script setup>
defineProps({
  titulo: { type: String, required: true },
  subtitulo: { type: String, default: '' },
})
</script>

<template>
  <header class="cabecalho">
    <h1>{{ titulo }}</h1>
    <p v-if="subtitulo">{{ subtitulo }}</p>
  </header>
</template>

<style scoped>
.cabecalho {
  padding: 26px 20px 20px;
  text-align: center;
}
h1 {
  font-family: var(--display);
  font-weight: 600;
  font-size: clamp(2rem, 9vw, 3rem);
  margin: 0 0 6px;
  overflow-wrap: anywhere;
}
p {
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
  margin: 0;
}
</style>
