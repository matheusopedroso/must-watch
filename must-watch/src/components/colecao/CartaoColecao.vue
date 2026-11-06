<script setup>
/*
 * O cartão de uma coleção ou franquia (faixa Coleções da Início, FaixaColecoes.vue): os três
 * primeiros pôsteres em leque sobre a cena escurecida — dá para ver de cara que ali é um conjunto,
 * e não um filme. Ao passar o mouse, o leque abre. Embaixo, o nome e "Franquia · 4 de 14 vistos".
 * Sem pôsteres (entrada antiga do catálogo), só a cena, como os outros cartões.
 *   <CartaoColecao :entrada="e" :posteres="['/a.jpg', …]" :info="'Franquia · 8 filmes'" />
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { imagem } from '@/services/tmdb/imagens'
import { rotaDaColecao } from '@/utils/colecoes'

const props = defineProps({
  entrada: { type: Object, required: true }, // a linha do catálogo (utils/colecoes.js)
  posteres: { type: Array, default: () => [] },
  info: { type: String, default: '' },
  comImagem: { type: Boolean, default: true }, // false: ainda sem pedir as imagens (o trilho decide: useTrilho → pedeImagem)
  para: { type: [String, Object], default: null }, // outro destino (a Tier List dela); sem ele, a página da coleção
})
// o do meio é o 1º (fica por cima); os outros dois abrem para os lados
const pilha = computed(() => {
  const [primeiro, segundo, terceiro] = props.posteres
  return [segundo && { p: segundo, lado: -1 }, terceiro && { p: terceiro, lado: 1 }, primeiro && { p: primeiro, lado: 0 }].filter(Boolean)
})
/* o tamanho da cena: atrás do leque, a pequena basta; sozinha, a maior. Franquia do TMDB sem pôster
   no catálogo ganha o leque logo depois (FaixaColecoes busca): já começa na pequena — senão baixava
   as duas, uma ao abrir e outra quando os pôsteres chegavam */
const tamanhoDaCena = computed(() => (pilha.value.length || props.entrada.tmdb ? 'c' : 'g'))
</script>

<template>
  <RouterLink v-aquecer-topo="entrada.fundo" :to="para || rotaDaColecao(entrada)" class="cartao-colecao cartao-vivo d-grid gap-sx">
    <span class="palco capa-viva radius-default overflow-hidden" :class="{ 'com-pilha': pilha.length }">
      <img v-if="entrada.fundo" class="cena" :src="comImagem ? imagem(entrada.fundo, tamanhoDaCena) : undefined" alt="" loading="lazy" />
      <span v-if="pilha.length" class="pilha" aria-hidden="true">
        <img v-for="item in pilha" :key="item.p" class="poster" :style="{ '--lado': item.lado }" :src="comImagem ? imagem(item.p, 'm') : undefined" alt="" loading="lazy" />
      </span>
    </span>
    <strong class="nome nome-vivo" :title="entrada.nome">{{ entrada.nome }}</strong>
    <small v-if="info" class="info">{{ info }}</small>
  </RouterLink>
</template>

<style scoped>
.cartao-colecao { min-width: 0; align-content: start; color: var(--cream); text-decoration: none; scroll-snap-align: start; }
.palco { position: relative; display: block; aspect-ratio: 16 / 9; background: var(--ink-2); }
.cena { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
/* com a pilha, a cena vira fundo: escura e um pouco desfocada, para os pôsteres saltarem */
.com-pilha .cena { filter: brightness(0.42) saturate(1.2) blur(2px); transform: scale(1.08); }
.pilha { position: absolute; inset: 0; }
/* cada pôster no centro do quadro (78% da altura); o leque é só o transform */
.poster {
  position: absolute; top: 11%; left: 50%; height: 78%; aspect-ratio: 2 / 3; margin-left: calc(-78% * 9 / 16 * 2 / 3 / 2);
  object-fit: cover; border-radius: var(--raio-sx);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(var(--cream-rgb), 0.12);
  transform: translateX(calc(var(--lado) * 42%)) rotate(calc(var(--lado) * 8deg)) scale(calc(1 - (var(--lado) * var(--lado)) * 0.1));
  transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.3s ease;
}
/* os dos lados um pouco mais escuros: o da frente é o primeiro da coleção */
.poster:not(:last-child) { filter: brightness(0.82); }
/* o leque abre ao passar o mouse (ou com o foco do teclado); a cena acende só um pouco (o
   cartão-vivo clareia a imagem toda, e o fundo competiria com os pôsteres) */
@media (hover: hover) and (pointer: fine) {
  .cartao-colecao:hover .com-pilha .cena { filter: brightness(0.6) saturate(1.25) blur(2px); }
  .cartao-colecao:hover .poster { transform: translateX(calc(var(--lado) * 62%)) rotate(calc(var(--lado) * 12deg)) scale(calc(1 - (var(--lado) * var(--lado)) * 0.08)); }
}
.cartao-colecao:focus-visible .poster { transform: translateX(calc(var(--lado) * 62%)) rotate(calc(var(--lado) * 12deg)); }
@media (prefers-reduced-motion: reduce) { .poster { transition: none; } }
.nome { overflow: hidden; font-family: var(--ui); font-size: 0.8125rem; text-overflow: ellipsis; white-space: nowrap; }
.info { overflow: hidden; color: var(--muted); font-size: 0.75rem; text-overflow: ellipsis; white-space: nowrap; }
</style>
