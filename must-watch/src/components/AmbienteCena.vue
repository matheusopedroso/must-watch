<script setup>
/*
 * A cor ambiente da página: a cena do título (ou da coleção) bem desfocada e escura, fixa atrás de
 * tudo — a página inteira ganha o tom da obra (Toy Story azulada, Stranger Things avermelhada),
 * e não só o topo. Nenhuma consulta: é a mesma cena do topo, em tamanho pequeno (cache do navegador).
 *
 *   <AmbienteCena :cena="midia.fundo" />    o caminho do TMDB; sem cena, nada
 *
 * Usado em DetalhesView.vue, colecao/PaginaColecao.vue, especial/PaginaEspecial.vue e no banner da Início (BannerEscolhas.vue,
 * troca com o título da vez: um some enquanto o outro aparece). Fica atrás do topo (z-index -3: as
 * camadas do banner usam -2) e some com "reduzir transparência". Com ela na tela, a luz de fundo do
 * App.vue apaga (assets/base/_ambiente.scss).
 */
import { computed } from 'vue'
import { imagem } from '@/services/tmdb/imagens'

const props = defineProps({ cena: { type: String, default: null } })
const fundo = computed(() => (props.cena ? `url(${imagem(props.cena, 'c')})` : null))
</script>

<template>
  <Transition name="ambiente">
    <div v-if="fundo" :key="fundo" class="ambiente-cena" :style="{ '--cena-ambiente': fundo }" aria-hidden="true"></div>
  </Transition>
</template>

<style scoped>
.ambiente-cena {
  position: fixed; inset: -12%; z-index: -3; pointer-events: none;
  background: var(--cena-ambiente) center / cover no-repeat;
  filter: blur(80px) saturate(1.5) brightness(0.6);
  opacity: 0.42;
}
.ambiente-enter-active, .ambiente-leave-active { transition: opacity 0.8s ease; }
.ambiente-enter-from, .ambiente-leave-to { opacity: 0; }
@media (prefers-reduced-transparency: reduce) { .ambiente-cena { display: none; } }
</style>
