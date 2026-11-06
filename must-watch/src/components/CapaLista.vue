<script setup>
/*
 * Capa de uma lista, em pé (2:3, como os pôsteres ao lado dela): o pôster escolhido ocupando
 * tudo, ou o mosaico de 4 pôsteres (2 × 2: cada um cabe inteiro, sem corte), ou um ícone quando
 * está vazia. Com 2 ou 3 títulos, o mosaico cortaria os pôsteres em tiras: vai o primeiro inteiro. Quem escolhe é a pessoa, em Listas → abrir a lista → "Capa"
 * (utils/capaLista.js). O `capa` que chega aqui é o CAMINHO do pôster, já resolvido por quem
 * chama — a lista local resolve pela chave, a lista pública recebe pronto do banco.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { postersDoMosaico } from '@/utils/capaLista'

const props = defineProps({
  itens: { type: Array, default: () => [] },
  capa: { type: String, default: null }, // caminho do pôster escolhido (null = mosaico)
  queroVer: { type: Boolean, default: false },
})

const posters = computed(() => {
  if (props.capa) return [props.capa]
  const mosaico = postersDoMosaico(props.itens)
  return mosaico.length >= 4 ? mosaico.slice(0, 4) : mosaico.slice(0, 1)
})
const unica = computed(() => posters.value.length === 1)
</script>

<template>
  <div
    class="capa"
    :class="[`n${posters.length}`, { unica, vazia: !posters.length, 'quero-ver': queroVer }]"
  >
    <img v-for="p in posters" :key="p" :src="imagem(p, unica ? 'c' : 'm')" alt="" loading="lazy" />
    <template v-if="!posters.length">
      <!-- o Quero ver é o marcador (o mesmo do BotaoQueroVer) -->
      <svg v-if="queroVer" class="marcador traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z" /></svg>
      <IconeApp nome="lista" v-else />
    </template>
  </div>
</template>

<style scoped>
.capa {
  display: grid;
  gap: 4px;
  aspect-ratio: 2 / 3;
  border-radius: var(--raio);
  overflow: hidden;
  background: var(--ink-2);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5),
    0 0 0 1px rgba(var(--cream-rgb), 0.07);
  transition: transform 0.18s ease;
}
img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  min-height: 0;
}
/* 4 pôsteres 2:3 num quadro 2:3: cada um inteiro */
.n4 {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
}
.vazia {
  place-items: center;
  color: var(--muted);
}
.vazia svg {
  width: 34px;
  height: 34px;
  stroke-width: 1.8;
  opacity: 0.6;
}
.vazia.quero-ver {
  background: linear-gradient(160deg, rgba(var(--gold-rgb), 0.14), var(--ink-2));
}
.marcador {
  width: 32px;
  height: 32px;
  fill: var(--selecao);
  stroke: var(--selecao);
  opacity: 0.8;
}
</style>
