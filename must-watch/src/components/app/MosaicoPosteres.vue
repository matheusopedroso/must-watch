<script setup>
/*
 * Fundo de pôsteres (components/app/FundoPosteres.vue: tela de entrar e topo da vitrine): colunas
 * de pôsteres rolando sem fim, uma subindo e a vizinha descendo, levemente inclinadas. Cada coluna tem a lista duas vezes e anda
 * metade da própria altura: quando a 2ª cópia chega onde a 1ª estava, a volta é invisível.
 * Só transform (GPU); quem pede menos movimento vê o mosaico parado. Regra: utils/mosaico.js.
 */
import { computed } from 'vue'
import { imagem, srcsetPoster } from '@/services/tmdb/imagens'
import { colunasDoMosaico } from '@/utils/mosaico'

const props = defineProps({
  posteres: { type: Array, default: () => [] },
  fixo: { type: Boolean, default: true }, // false: dentro de um bloco (position absolute), não a tela toda
})
const colunas = computed(() => colunasDoMosaico(props.posteres))
</script>

<template>
  <div v-if="colunas.length" class="mosaico" :class="{ contido: !fixo }" aria-hidden="true">
    <div v-for="col in colunas" :key="col.id" class="coluna">
      <div class="trilha d-flex d-flex-col" :class="{ desce: !col.sobe }" :style="{ animationDuration: `${col.duracao}s` }">
        <img
          v-for="(p, i) in [...col.posteres, ...col.posteres]"
          :key="i"
          class="m-b-default radius-sx"
          :src="imagem(p, 'c')"
          :srcset="srcsetPoster(p)"
          sizes="(max-width: 760px) 24vw, 13vw"
          alt=""
          decoding="async"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* maior que a tela e inclinado: as bordas das colunas ficam de fora */
.mosaico {
  position: fixed; inset: -16% -18%; z-index: 0; display: grid;
  grid-template-columns: repeat(10, 1fr); gap: 16px; transform: rotate(-8deg);
  opacity: 0; animation: mosaico-entra 1.2s ease-out 0.1s forwards; pointer-events: none;
}
.trilha { animation: mosaico-rola linear infinite; will-change: transform; }
.trilha.desce { animation-direction: reverse; }
.trilha img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; filter: saturate(1.15); }
.mosaico.contido { position: absolute; }
@keyframes mosaico-entra { to { opacity: 1; } }
@keyframes mosaico-rola { from { transform: translateY(0); } to { transform: translateY(-50%); } }
@media (max-width: 760px) {
  .mosaico { grid-template-columns: repeat(5, 1fr); inset: -12% -30%; }
  .coluna:nth-child(n + 6) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .mosaico { animation: none; opacity: 1; }
  .trilha { animation: none; }
}
</style>
