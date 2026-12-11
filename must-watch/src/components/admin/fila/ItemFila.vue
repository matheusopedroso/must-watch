<script setup>
/* Um título da Fila de dublagem: posição, pôster, nome, ano e tipo, e o que mais vier (slot "info"). Abre a página do título. */
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'

defineProps({
  midia: { type: Object, required: true }, // { chave, tipo, id, titulo, poster, ano }
  posicao: { type: Number, required: true },
})
const ui = useUiStore()
</script>

<template>
  <button class="item" type="button" @click="ui.abrirDetalhes(midia)">
    <span class="posicao">{{ posicao }}</span>
    <img v-if="midia.poster" :src="imagem(midia.poster, 'p')" alt="" loading="lazy" />
    <span class="info">
      <strong><NomeDaObra :chave="midia.chave" :titulo="midia.titulo" /></strong>
      <small>{{ [midia.ano, midia.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}<slot name="info" /></small>
    </span>
    <IconeApp nome="seta-direita" class="seta" />
  </button>
</template>

<style scoped>
.item {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 8px 16px; border-radius: var(--raio-sx); cursor: pointer;
  border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); color: inherit; font: inherit; text-align: left;
}
.item:hover { border-color: rgba(var(--gold-rgb), 0.45); }
.posicao { width: 26px; flex: 0 0 auto; color: var(--muted); font-size: 0.75rem; font-weight: 800; text-align: right; }
.item img { width: 34px; aspect-ratio: 2 / 3; border-radius: var(--raio-sx); object-fit: cover; flex: 0 0 auto; }
.info { flex: 1; min-width: 0; display: grid; gap: 4px; }
.info strong { font-size: 0.8438rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info small { color: var(--muted); font-size: var(--texto-min); }
.seta { width: 16px; height: 16px; stroke: var(--muted); stroke-width: 1.8; }
</style>
