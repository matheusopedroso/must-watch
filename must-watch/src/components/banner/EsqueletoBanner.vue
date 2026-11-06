<script setup>
/*
 * O esqueleto do topo das páginas de temporada e episódio enquanto elas carregam: o MESMO banner
 * (as classes da página pronta: hero-topo, hero-celular, hero-banner), com a faixa da cena, a
 * etiqueta, o nome, a série, a linha de dados, as ações (os mesmos AcaoIcone) e a sinopse. Antes
 * eram três linhas soltas a 120px do topo — o conteúdo de verdade chegava e a tela inteira pulava.
 *   <EsqueletoBanner :acoes="5" />
 */
import AcaoIcone from '@/components/AcaoIcone.vue'

defineProps({
  acoes: { type: Number, default: 4 }, // quantos botões a página pronta tem
})
</script>

<template>
  <section class="hero hero-topo hero-pagina hero-celular hero-banner esqueleto-banner" aria-busy="true" aria-label="Carregando">
    <div class="cena-esqueleto esqueleto" aria-hidden="true"></div>
    <div class="hero-overlay" aria-hidden="true"></div>

    <div class="hero-inner" aria-hidden="true">
      <div class="hero-info">
        <span class="esqueleto esq-etiqueta radius-pilula"></span>
        <span class="esqueleto esq-titulo radius-sx"></span>
        <span class="esqueleto esq-serie radius-sx"></span>
        <span class="esqueleto esq-meta radius-sx"></span>
        <div class="hero-actions linha-acoes" :style="{ '--acoes': acoes }">
          <AcaoIcone v-for="n in acoes" :key="n" :rotulo="'\u00a0'" disabled>
            <span class="esqueleto esq-icone radius-full"></span>
          </AcaoIcone>
        </div>
        <div class="esq-sinopse d-grid gap-sx m-t-default">
          <span class="esqueleto esq-texto radius-sx"></span>
          <span class="esqueleto esq-texto radius-sx"></span>
          <span class="esqueleto esq-texto curta radius-sx"></span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* a cena: no computador, o fundo do banner inteiro; no celular, a faixa 16:9 do alto */
.cena-esqueleto { position: absolute; inset: 0; z-index: -1; opacity: 0.5; }
.hero-info { display: grid; gap: 8px; }
.esq-etiqueta { width: 96px; height: 24px; }
.esq-titulo { width: min(360px, 80%); height: 40px; }
.esq-serie { width: 140px; height: 16px; }
.esq-meta { width: 200px; height: 14px; margin-top: 8px; }
.esq-icone { display: block; width: 100%; height: 100%; }
.esq-sinopse { width: 100%; justify-items: inherit; }
.esq-texto { width: min(560px, 100%); height: 14px; }
.esq-texto.curta { width: min(360px, 70%); }
@media (max-width: 560px) {
  .cena-esqueleto { inset: 0 0 auto; aspect-ratio: 16 / 9; }
  .hero-info { justify-items: center; }
  /* as colunas das ações como na página pronta: uma por botão, centradas (sem rótulo, encavalavam) */
  .hero-actions { width: 100%; grid-template-columns: repeat(var(--acoes), minmax(0, 72px)); justify-content: center; }
}
</style>
