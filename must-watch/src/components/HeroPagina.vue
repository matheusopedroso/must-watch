<script setup>
/*
 * O banner do topo das telas — o padrão do app: banner em cima, conteúdo organizado embaixo.
 * Usado pelas listas (HeroLista.vue) e pelo Perfil (AjustesView.vue).
 *
 * A cena (`cena`, caminho do TMDB) vai de ponta a ponta, sobe por baixo do menu e some aos poucos
 * embaixo, mostrando o fundo da página (como o banner da Início). Sem cena, um pôster desfocado
 * (`poster`); sem nenhum, só o fundo. O texto (slot padrão) fica à esquerda e as ações (slot
 * "acoes") à direita, encostados embaixo, na largura do conteúdo; no celular, uma coluna só.
 */
import { imagem, imagemFundo, srcsetBanner } from '@/services/tmdb/imagens'

defineProps({
  cena: { type: String, default: null },
  poster: { type: String, default: null },
})
</script>

<template>
  <section class="banner-pagina">
    <div class="fundo" aria-hidden="true">
      <img
        v-if="cena"
        class="fundo-img"
        :src="imagemFundo(cena)"
        :srcset="srcsetBanner(cena)"
        sizes="max(100vw, 107vh)"
        alt=""
        fetchpriority="high"
      />
      <img v-else-if="poster" class="fundo-img desfocado" :src="imagem(poster, 'c')" alt="" />
      <div class="veu" />
    </div>

    <div class="miolo d-grid gap-md">
      <div class="texto d-grid gap-default">
        <slot />
      </div>
      <div v-if="$slots.acoes" class="acoes d-flex flex-wrap align-center gap-sx">
        <slot name="acoes" />
      </div>
    </div>
  </section>
</template>

<style scoped>
/* sobe por baixo do menu (o .wrap reserva --topo-pagina) e vai de ponta a ponta */
.banner-pagina {
  position: relative;
  isolation: isolate;
  margin-top: calc(-1 * var(--topo-pagina));
  margin-bottom: 24px;
}
.fundo { position: absolute; inset: 0; z-index: -1; overflow: hidden; }
.fundo-img,
.veu {
  position: absolute;
  inset: 0;
  /* some aos poucos embaixo, mostrando o fundo de verdade da página (como o banner da Início) */
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 45%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 45%, transparent 100%);
}
.fundo-img { width: 100%; height: 100%; object-fit: cover; object-position: center 30%; }
.fundo-img.desfocado { filter: blur(32px) saturate(1.2); transform: scale(1.2); opacity: 0.6; }
.veu {
  background:
    linear-gradient(to bottom, rgba(var(--ink-rgb), 0.6) 0%, rgba(var(--ink-rgb), 0) 28%),
    linear-gradient(to right, rgba(var(--ink-rgb), 0.85) 0%, rgba(var(--ink-rgb), 0.35) 55%, rgba(var(--ink-rgb), 0.2) 100%),
    linear-gradient(to top, rgba(var(--ink-rgb), 0.7) 0%, rgba(var(--ink-rgb), 0) 50%);
}

/* texto à esquerda, ações à direita, na largura do conteúdo, encostados embaixo */
.miolo {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  min-height: clamp(400px, 60vh, 600px);
  margin: 0 auto;
  padding: calc(var(--topo-pagina) + 48px) 0 32px;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
}
.texto { max-width: 640px; }
.acoes { justify-content: flex-end; }

/* celular e tablet: tudo numa coluna, as ações embaixo do texto */
@media (max-width: 760px) {
  .miolo { grid-template-columns: 1fr; min-height: clamp(360px, 56vh, 520px); padding-bottom: 24px; }
  .acoes { justify-content: flex-start; }
}
</style>
