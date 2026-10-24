<script setup>
/*
 * Galeria do topo do título no celular: as cenas deslizam para o lado (sem bolinhas),
 * a primeira é sempre o banner. Fica atrás do degradê e do conteúdo do topo.
 * Só a primeira carrega na hora; as outras quando a pessoa toca ou desliza a galeria. O
 * loading="lazy" não bastava: numa faixa que rola de lado o navegador baixava as vizinhas junto
 * (~70 KB cada), disputando a rede com a primeira tela.
 * No desktop não aparece (o topo usa o fundo desfocado de sempre).
 */
import { ref } from 'vue'
import { imagem, imagemFundo, srcsetCena, srcsetFundo } from '@/services/tmdb/imagens'

defineProps({
  cenas: { type: Array, default: () => [] }, // caminhos do TMDB
  titulo: { type: String, default: '' },
  // imagens de episódio (stills): o TMDB só tem 300 px e a original (não tem 780/1280)
  episodio: { type: Boolean, default: false },
})

const liberadas = ref(false)
const liberar = () => { liberadas.value = true }
</script>

<template>
  <div
    v-if="cenas.length > 1"
    class="galeria"
    :aria-label="`Cenas de ${titulo}`"
    @touchstart.passive.once="liberar"
    @pointerdown.once="liberar"
    @scroll.passive.once="liberar"
    @focusin.once="liberar"
  >
    <img
      v-for="(c, i) in cenas"
      :key="c"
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
