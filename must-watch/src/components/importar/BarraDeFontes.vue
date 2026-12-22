<script setup>
/*
 * A barra das fontes da prévia única (22/12/2026, ModalImportarDublagem.vue): um chip por fonte lida (o nome e o
 * link da página/tópico; ✕ tira a fonte quando há mais de uma), "+ Fonte" (volta à escolha: o que for lido soma) e
 * "+ AniList" no anime que ainda não tem. Só mostra e avisa: quem lê e soma é o modal.
 */
import { ROTULO_DA_FONTE } from '@/utils/previaUnica'

defineProps({
  fontes: { type: Array, default: () => [] },     // [{ id, fonte: { nome, url, titulo } }] (usePreviaDaImportacao)
  anime: { type: Boolean, default: false },        // anime japonês: oferece o AniList
})
const emit = defineEmits(['somar', 'tirar'])
</script>

<template>
  <div class="barra-fontes d-flex flex-wrap align-center gap-sx m-b-default">
    <span class="rotulo-caps txt-color-muted">Fontes</span>
    <span v-for="f in fontes" :key="f.id" class="chip-fonte d-inline-flex align-center gap-sx radius-pilula txt-size-sx">
      <a v-if="f.fonte?.url" :href="f.fonte.url" target="_blank" rel="noopener">✓ {{ ROTULO_DA_FONTE[f.id] || f.id }}<span v-if="f.fonte.titulo" class="titulo-fonte"> · {{ f.fonte.titulo }}</span></a>
      <span v-else>✓ {{ ROTULO_DA_FONTE[f.id] || f.id }}</span>
      <button v-if="fontes.length > 1" class="tirar p-0" type="button" :aria-label="`Tirar ${ROTULO_DA_FONTE[f.id] || f.id} da prévia`" @click="emit('tirar', f.id)">
        <span aria-hidden="true">✕</span>
      </button>
    </span>
    <button class="btn-link p-0 txt-size-sx" type="button" @click="emit('somar', 'wiki')">+ Fonte</button>
    <button v-if="anime && !fontes.some((f) => f.id === 'anilist')" class="btn-link p-0 txt-size-sx" type="button" @click="emit('somar', 'anilist')">+ AniList</button>
  </div>
</template>

<style scoped>
.chip-fonte { padding: 4px 8px; border: 1px solid rgba(var(--cream-rgb), 0.14); }
.chip-fonte a { color: var(--gold); text-decoration: none; }
.titulo-fonte { color: var(--muted); }
.tirar { background: none; border: 0; color: inherit; cursor: pointer; display: inline-flex; }
</style>
