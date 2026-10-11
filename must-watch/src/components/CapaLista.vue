<script setup>
/*
 * Capa de uma lista: o pôster escolhido ocupando tudo, ou o mosaico com até 4 pôsteres, ou um
 * ícone quando está vazia. Quem escolhe é a pessoa, em Listas → abrir a lista → "Capa"
 * (utils/capaLista.js). O `capa` que chega aqui é o CAMINHO do pôster, já resolvido por quem
 * chama — a lista local resolve pela chave, a lista pública recebe pronto do banco.
 */
import { computed } from 'vue'
import { imagem } from '@/services/tmdb'
import { postersDoMosaico } from '@/utils/capaLista'

const props = defineProps({
  itens: { type: Array, default: () => [] },
  capa: { type: String, default: null }, // caminho do pôster escolhido (null = mosaico)
  queroVer: { type: Boolean, default: false },
})

const posters = computed(() => (props.capa ? [props.capa] : postersDoMosaico(props.itens)))
const unica = computed(() => Boolean(props.capa))
</script>

<template>
  <div
    class="capa"
    :class="[`n${posters.length}`, { unica, vazia: !posters.length, 'quero-ver': queroVer }]"
  >
    <img v-for="p in posters" :key="p" :src="imagem(p, unica ? 'c' : 'm')" alt="" loading="lazy" />
    <template v-if="!posters.length">
      <span v-if="queroVer" class="coracao">❤</span>
      <svg v-else viewBox="0 0 24 24">
        <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
      </svg>
    </template>
  </div>
</template>

<style scoped>
.capa {
  display: grid;
gap: 4px;
  aspect-ratio: 1;
border-radius: 16px;
  overflow: hidden;
  background: var(--ink-2);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5),
    0 0 0 1px rgba(244, 237, 224, 0.07);
  transition: transform 0.18s ease;
}
img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  min-height: 0;
}
/* pôster 2:3 num quadrado: mostra o meio para cima, onde está a arte (o nome fica embaixo) */
.unica img { object-position: 50% 35%; }
.n2 {
  grid-template-columns: 1fr 1fr;
}
.n3,
.n4 {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
}
.n3 img:first-child {
  grid-row: span 2;
}
.vazia {
  place-items: center;
  color: var(--muted);
}
.vazia svg {
  width: 34px;
  height: 34px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  opacity: 0.6;
}
.vazia.quero-ver {
  background: linear-gradient(160deg, rgba(var(--gold-rgb), 0.14), var(--ink-2));
}
.coracao {
font-size: 32px;
  color: var(--gold);
  opacity: 0.8;
}
</style>
