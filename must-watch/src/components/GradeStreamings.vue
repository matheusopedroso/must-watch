<script setup>
/*
 * A grade de streamings com busca: os logos para marcar o que a pessoa assina. Só mostra; a
 * lista e a seleção são do composables/useEscolhaStreamings.js (modal "Meus streamings" e
 * passo das boas-vindas).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { imagem } from '@/services/tmdb/imagens'

defineProps({
  provedores: { type: Array, default: () => [] }, // todos (para saber se a lista carregou)
  visiveis: { type: Array, default: () => [] },
  selecionados: { type: Set, required: true },
  carregando: { type: Boolean, default: false },
})
const busca = defineModel('busca', { type: String, default: '' })
const emit = defineEmits(['alternar'])
</script>

<template>
  <input v-model="busca" class="busca w-full m-b-default" type="search" placeholder="Buscar serviço…" aria-label="Buscar serviço" />

  <div v-if="carregando" class="grade">
    <div v-for="n in 12" :key="n" class="item esqueleto" />
  </div>
  <p v-else-if="!provedores.length" class="vazio txt-color-muted txt-align-center p-t-default p-b-default">Não deu para carregar a lista agora. Tente de novo em instantes.</p>
  <EstadoVazio v-else-if="!visiveis.length" compacto texto="Nenhum serviço com esse nome." />
  <div v-else class="grade">
    <button
      v-for="p in visiveis"
      :key="p.id"
      class="item"
      :class="{ marcado: selecionados.has(p.id) }"
      type="button"
      :aria-pressed="selecionados.has(p.id)"
      @click="emit('alternar', p.id)"
    >
      <img :src="imagem(p.logo, 'p')" :alt="p.nome" loading="lazy" />
      <span class="nome">{{ p.nome }}</span>
      <span v-if="p.extra" class="extra txt-color-muted txt-align-center">{{ p.extra }}</span>
      <span class="check" aria-hidden="true">✓</span>
    </button>
  </div>
</template>

<style scoped>
.busca {
  padding: 8px 16px;
  border-radius: var(--raio-sx);
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
}
.busca:focus { border-color: var(--gold); }
.grade {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
@media (min-width: 420px) {
  .grade { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-height: 98px;
  padding: 16px 8px 8px;
  border-radius: var(--raio);
  border: 1.5px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.15s;
}
.item:active { transform: scale(0.96); }
.item.marcado {
  border-color: var(--selecao);
  background: rgba(var(--selecao-rgb), 0.1);
}
.item img {
  width: 44px;
  height: 44px;
  border-radius: var(--raio-sx);
  object-fit: cover;
}
.item.esqueleto { border: 0; cursor: default; }
.nome {
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.extra { font-size: 0.75rem; line-height: 1.2; }
.check {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--gold);
  color: var(--sobre-destaque);
  font-size: 0.75rem;
  font-weight: 900;
  opacity: 0;
  transform: scale(0.6);
  transition: opacity 0.15s, transform 0.15s;
}
.item.marcado .check { opacity: 1; transform: none; }
.vazio { margin: 0; font-size: 0.75rem; }
</style>
