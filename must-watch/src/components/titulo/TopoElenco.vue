<script setup>
/*
 * O topo da página do elenco completo (/titulo/:tipo/:id/elenco): o nome do título (volta para a
 * aba Elenco) e o título da página. Aparece já no carregamento, antes dos detalhes chegarem
 * (aberta pelo link direto, a página mostrava só o esqueleto): sem o nome, "Voltar ao título".
 */
defineProps({
  titulo: { type: String, default: '' },
  href: { type: String, required: true },
})
const emit = defineEmits(['voltar'])
</script>

<template>
  <header class="topo-elenco d-grid gap-sx m-b-md">
    <a class="voltar-titulo" :href="href" @click.prevent="emit('voltar')">← {{ titulo || 'Voltar ao título' }}</a>
    <h1 class="m-0">Elenco</h1>
  </header>
</template>

<style scoped>
.topo-elenco h1 { font-size: 1.75rem; line-height: 1.2; }
.voltar-titulo { justify-self: start; color: var(--gold); font-size: 0.875rem; font-weight: 700; text-decoration: none; }
.voltar-titulo:hover, .voltar-titulo:focus-visible { text-decoration: underline; }
</style>
