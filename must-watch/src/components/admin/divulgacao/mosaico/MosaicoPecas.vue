<script setup>
/*
 * A escolha dos quadros de um mosaico: as miniaturas (toque para pôr ou tirar), quantas entram e
 * "Marcar os primeiros". Com `rotulo` na peça (o mosaico do personagem: as vozes), o nome aparece
 * embaixo da miniatura; sem imagem, as iniciais.
 */
import { imagem } from '@/services/tmdb/imagens'

defineProps({
  titulo: { type: String, required: true }, // "Personagens", "Vozes"
  pecas: { type: Array, required: true },
  usadas: { type: Number, required: true },
  capacidade: { type: Number, required: true },
  marcada: { type: Function, required: true },
  dica: { type: String, default: '' },
  dicaDe: { type: Function, default: (p) => p.titulo || '' }, // o title de cada miniatura
})
const emit = defineEmits(['alternar', 'marcar-os-primeiros'])
const iniciais = (t) => String(t || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
</script>

<template>
  <div class="d-grid gap-sx">
    <div class="d-flex flex-wrap align-center justify-between gap-sx">
      <span class="legenda txt-color-muted rotulo-caps">{{ titulo }} ({{ usadas }}/{{ capacidade }})</span>
      <button class="link-acao" type="button" @click="emit('marcar-os-primeiros')">Marcar os primeiros</button>
    </div>
    <p v-if="dica" class="dica m-0">{{ dica }}</p>
    <div class="pecas d-grid gap-sx">
      <button
        v-for="p in pecas"
        :key="p.id"
        class="peca position-relative radius-default"
        :class="{ ativa: marcada(p), 'com-rotulo': p.rotulo }"
        type="button"
        :aria-pressed="marcada(p)"
        :title="dicaDe(p)"
        @click="emit('alternar', p)"
      >
        <img v-if="p.imagem" :src="imagem(p.imagem, 'p')" :alt="p.rotulo || p.personagem" loading="lazy" referrerpolicy="no-referrer" />
        <span v-else class="iniciais flex-center">{{ iniciais(p.rotulo || p.personagem) }}</span>
        <span v-if="p.rotulo" class="rotulo">{{ p.rotulo }}</span>
        <span v-if="marcada(p)" class="marca flex-center radius-full" aria-hidden="true">✓</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.pecas { grid-template-columns: repeat(auto-fill, 64px); grid-auto-rows: 64px; max-height: 440px; overflow-y: auto; padding-right: 8px; }
.pecas:has(.com-rotulo) { grid-template-columns: repeat(auto-fill, 80px); grid-auto-rows: 80px; }
.peca { width: 100%; height: 100%; padding: 0; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; opacity: 0.45; transition: opacity 0.15s, border-color 0.15s; }
.peca img { width: 100%; height: 100%; object-fit: cover; display: block; }
.peca.ativa { opacity: 1; border-color: rgba(var(--selecao-rgb), 0.8); }
.iniciais { width: 100%; height: 100%; color: var(--gold); font-family: var(--display); font-size: 1.25rem; font-weight: 900; }
.rotulo {
  position: absolute; inset: auto 0 0; padding: 8px 4px 4px;
  background: linear-gradient(transparent, rgba(10, 8, 6, 0.9)); color: var(--cream);
  font-size: 0.625rem; font-weight: 700; line-height: 1.2; text-align: left;
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.marca { position: absolute; top: 4px; right: 4px; width: 20px; height: 20px; background: var(--gold); color: var(--ink, #14100b); font-size: 0.75rem; font-weight: 800; }
.link-acao { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.8125rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
</style>
