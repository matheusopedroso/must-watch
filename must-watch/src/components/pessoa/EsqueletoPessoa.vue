<script setup>
/*
 * O esqueleto da página da pessoa (e do estúdio) enquanto ela carrega: o MESMO banner — a arte,
 * a foto, as etiquetas, o nome, os dados em colunas, a descrição, os ícones de ação e a ficha à
 * direita no computador — e uma faixa de títulos embaixo. Usa as classes da própria página
 * (paginas/_pessoa.scss, .hero-pessoa), então a troca para a página pronta não pula.
 *   <EsqueletoPessoa />            pessoa (foto 2:3)
 *   <EsqueletoPessoa quadrado />   estúdio (logo num quadro quadrado)
 */
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import FaixaTitulos from '@/components/FaixaTitulos.vue'

defineProps({
  quadrado: { type: Boolean, default: false },
})
</script>

<template>
  <div class="esqueleto-pessoa" aria-busy="true" aria-label="Carregando">
    <section class="hero hero-topo hero-pessoa" :class="{ 'foto-cheia': !quadrado }">
      <img class="hero-arte" src="/banners/pessoa.webp" alt="" aria-hidden="true" fetchpriority="high" />
      <div class="hero-overlay" aria-hidden="true"></div>

      <div class="hero-inner" aria-hidden="true">
        <div class="poster-wrap">
          <div class="poster esqueleto" :class="{ quadrado }"></div>
        </div>

        <div class="hero-info d-grid gap-default">
          <div class="etiquetas">
            <span class="esqueleto esq-etiqueta radius-pilula"></span>
            <span class="esqueleto esq-etiqueta curta radius-pilula"></span>
          </div>
          <span class="esqueleto esq-nome radius-sx"></span>
          <div class="d-flex flex-wrap gap-lg">
            <div v-for="n in 2" :key="n" class="d-grid gap-sx">
              <span class="esqueleto esqueleto-rotulo radius-sx"></span>
              <span class="esqueleto esqueleto-valor radius-sx"></span>
            </div>
          </div>
          <div class="d-grid gap-sx">
            <span class="esqueleto esq-texto radius-sx"></span>
            <span class="esqueleto esq-texto radius-sx"></span>
            <span class="esqueleto esq-texto curta radius-sx"></span>
          </div>
          <div class="d-flex gap-default">
            <span v-for="n in 4" :key="n" class="esqueleto esq-acao radius-full"></span>
          </div>
        </div>

        <!-- a ficha à direita: só no computador (no celular ela fica no conteúdo) -->
        <CartaoFicha class="ficha-pessoa so-ficha-ao-lado" carregando :esqueletos="5" />
      </div>
    </section>

    <main class="conteudo">
      <FaixaTitulos id="esqueleto-pessoa-faixa" carregando />
    </main>
  </div>
</template>

<style scoped>
.poster.quadrado { aspect-ratio: 1; }
.esq-etiqueta { display: block; width: 104px; height: 24px; }
.esq-etiqueta.curta { width: 64px; }
.esq-nome { display: block; width: min(360px, 80%); height: 48px; }
.esq-texto { display: block; width: min(560px, 100%); height: 16px; }
.esq-texto.curta { width: min(320px, 60%); }
.esq-acao { display: block; width: 40px; height: 40px; }
@media (max-width: 760px) {
  .so-ficha-ao-lado { display: none; }
}
</style>
