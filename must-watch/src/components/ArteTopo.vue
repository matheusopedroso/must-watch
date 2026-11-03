<script setup>
/*
 * A arte do topo das telas sem imagem própria: public/banners/pessoa.webp no tom azul-petróleo,
 * de ponta a ponta (100vw), começando por baixo do menu e sumindo no fundo da página como os
 * outros banners. Fica atrás de quem a contém — o pai precisa de `position: relative` e
 * `isolation: isolate` (a arte vai com z-index -1).
 *
 *   <header class="meu-topo"> <ArteTopo /> …o conteúdo do topo… </header>
 *
 * Usada pelo TopoPagina (todas as telas de conteúdo) e pelas telas com topo próprio (Sessão do
 * dia, Instalar). Mesmo arquivo da pessoa e do estúdio: nenhum download a mais.
 */
</script>

<template>
  <img class="arte-topo" src="/banners/pessoa.webp" alt="" aria-hidden="true" fetchpriority="high" />
</template>

<style scoped>
.arte-topo {
  position: absolute; z-index: -1; pointer-events: none;
  top: calc(-1 * var(--topo-pagina)); left: 50%; width: 100vw; height: calc(100% + var(--topo-pagina));
  transform: translateX(-50%); object-fit: cover;
  /* o tom frio: a arte quente da pessoa puxada para o azul-petróleo, mais escura e menos saturada.
     Num tema do momento, o tom do tema (utils/temas.js → arte, em --arte-filtro no <html>) */
  filter: var(--arte-filtro, hue-rotate(150deg) saturate(0.55) brightness(0.7));
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
}
</style>
