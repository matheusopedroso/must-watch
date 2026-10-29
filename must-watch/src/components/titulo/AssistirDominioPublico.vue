<script setup>
/*
 * Selo "▶ Assistir grátis" ao lado do tipo (Filme/Série) quando o filme está no acervo em
 * domínio público (utils/dominioPublico.js). Toca aqui mesmo, no player do App (PlayerTrailer.vue,
 * que segue tocando no canto ao trocar de tela), com o vídeo do Internet Archive e, se o admin
 * enviou, a legenda em português (composables/useClassicos.js).
 */
import { computed } from 'vue'
import { useClassicos } from '@/composables/useClassicos'
import { filmeDoAcervo } from '@/utils/dominioPublico'

const props = defineProps({ midia: { type: Object, required: true } })
const { legendaDe, assistir: assistirClassico } = useClassicos()

const filme = computed(() => filmeDoAcervo(props.midia?.chave))
const legendado = computed(() => Boolean(filme.value?.video && legendaDe(filme.value)))
const assistir = () => assistirClassico(props.midia)
</script>

<template>
  <button
    v-if="filme"
    class="selo-classico d-inline-flex align-center gap-sx"
    type="button"
    :title="`Domínio público: assista ${midia.titulo} aqui, de graça, sem anúncios${legendado ? ', com legenda em português' : ''} (Internet Archive)`"
    @click="assistir"
  >
    <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
    Assistir grátis
  </button>
</template>

<style scoped>
/* mesmo formato do selo do tipo (Filme/Série) e do da Pluto TV */
.selo-classico {
  padding: 4px 8px; border-radius: var(--raio-pilula); color: var(--teal); cursor: pointer;
  border: 1px solid rgba(var(--teal-rgb), 0.55); background: rgba(var(--ink-rgb), 0.34);
  font-family: inherit; font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
.selo-classico:hover, .selo-classico:focus-visible { border-color: var(--teal); color: #fff; }
.selo-classico svg { width: 10px; height: 10px; fill: currentColor; }
@media (max-width: 560px) { .selo-classico { font-size: var(--texto-min); } }
</style>
