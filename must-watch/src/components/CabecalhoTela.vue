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
padding: 24px 16px 16px;
  text-align: center;
}
h1 {
  font-family: var(--display);
  font-weight: 600;
  font-size: clamp(32px, 9vw, 48px);
margin: 0 0 8px;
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
