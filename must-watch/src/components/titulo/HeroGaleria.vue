<script setup>
/*
 * Galeria do topo do título no celular: as cenas deslizam para o lado (sem bolinhas),
 * a primeira é sempre o banner. Fica atrás do degradê e do conteúdo do topo.
 * Só a primeira carrega na hora; as outras quando a pessoa toca ou desliza a galeria. O
 * loading="lazy" não bastava: numa faixa que rola de lado o navegador baixava as vizinhas junto
 * (~70 KB cada), disputando a rede com a primeira tela.
 * Cada cena surge quando chega (v-surgir), por cima do borrão da primeira (a página põe).
 * Aparece a partir de `minimo` cenas (2: com uma só, a página usa o fundo dela). O título e a
 * franquia usam 1: a cena sozinha também vem daqui, no mesmo tamanho (srcset) que a galeria
 * pede — antes, o fundo era sempre a w1280 e, quando as outras cenas chegavam, o celular 2× ainda
 * baixava a w780 da galeria: a mesma cena duas vezes.
 * Só existe no celular (≤560 px): no computador o topo usa a cena nítida (.hero-cena). Antes ficava
 * só escondida no CSS, e a primeira cena baixava do mesmo jeito (uma w1280 a mais numa tela larga).
 */
import { ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { imagem, imagemFundo, srcsetCena, srcsetFundo } from '@/services/tmdb/imagens'

defineProps({
  cenas: { type: Array, default: () => [] }, // caminhos do TMDB
  titulo: { type: String, default: '' },
  // imagens de episódio (stills): o srcset delas (srcsetCena: 300, 500, 780 e a original)
  episodio: { type: Boolean, default: false },
  minimo: { type: Number, default: 2 },
})

const celular = useMediaQuery('(max-width: 560px)')
const liberadas = ref(false)
const liberar = () => { liberadas.value = true }
</script>

<template>
  <div
    v-if="celular && cenas.length >= minimo"
    class="galeria"
    role="group"
    tabindex="0"
    :aria-label="`Cenas de ${titulo}`"
    @touchstart.passive.once="liberar"
    @pointerdown.once="liberar"
    @scroll.passive.once="liberar"
    @focusin.once="liberar"
  >
    <img
      v-for="(c, i) in cenas"
      :key="c"
      v-surgir
      class="cena"
      :src="i === 0 || liberadas ? (episodio ? imagem(c, 'g') : imagemFundo(c)) : undefined"
      :srcset="i === 0 || liberadas ? (episodio ? srcsetCena(c) : srcsetFundo(c)) : undefined"
      sizes="100vw"
      :fetchpriority="i === 0 ? 'high' : 'auto'"
      :alt="i === 0 ? '' : `Cena ${i + 1} de ${titulo}`"
      :loading="i === 0 ? 'eager' : 'lazy'"
      decoding="async"
      draggable="false"
    />
  </div>
</template>

<style scoped>
.galeria { display: none; }
@media (max-width: 560px) {
  /* ocupa só a faixa da imagem (16:9 na largura da tela), no topo do banner */
  .galeria {
    position: absolute; top: 0; left: 0; right: 0; z-index: 0; display: flex;
    aspect-ratio: 16 / 9; overflow-x: auto; overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory; scrollbar-width: none; touch-action: pan-x pan-y;
  }
  .galeria::-webkit-scrollbar { display: none; }
  .cena { flex: 0 0 100%; width: 100%; height: 100%; object-fit: cover; scroll-snap-align: start; scroll-snap-stop: always; user-select: none; }
}
</style>
