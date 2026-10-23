<script setup>
/*
 * Vitrine: a "/" de quem ainda não está no beta (views/InicioView.vue escolhe). Apresenta o app,
 * mostra o que já tem dentro (vozes e títulos em alta com dublagem, que abrem as páginas abertas)
 * e leva ao convite. O Google lê a mesma apresentação no HTML do build (vite.config.js →
 * vitrineNoHtml, utils/paginaServidor.js). Dados: composables/useVitrine.js.
 */
import { onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import HeroVitrine from '@/components/vitrine/HeroVitrine.vue'
import RecursosVitrine from '@/components/vitrine/RecursosVitrine.vue'
import VozesVitrine from '@/components/vitrine/VozesVitrine.vue'
import TitulosVitrine from '@/components/vitrine/TitulosVitrine.vue'
import ChamadaVitrine from '@/components/vitrine/ChamadaVitrine.vue'
import { useVitrine } from '@/composables/useVitrine'
import { useUiStore } from '@/stores/ui'
import { PAGINAS_ABERTAS } from '@/utils/vitrine'
import { EMAIL_CONTATO, mailtoContato } from '@/utils/dominio'

const { vozes, titulos, fundo, numeros } = useVitrine()

// a abertura (AberturaApp) espera a Início ficar pronta; aqui não há o que esperar
const ui = useUiStore()
onMounted(() => { ui.inicioPronto = true })
</script>

<template>
  <div class="vitrine">
    <!-- por cima do topo (o fundo de pôsteres vai até a borda de cima) -->
    <header class="topo-vitrine p-i-default p-t-default">
      <div class="d-flex align-center justify-between gap-default">
        <RouterLink to="/" aria-label="Must Watch, início"><img src="/must-watch-logo.svg" alt="Must Watch" class="logo" /></RouterLink>
        <RouterLink class="btn contorno radius-md small" :to="{ name: 'entrar' }">Entrar</RouterLink>
      </div>
    </header>

    <HeroVitrine :fundo="fundo" />

    <div class="miolo d-grid gap-xl p-i-default">
      <RecursosVitrine />
      <TitulosVitrine :titulos="titulos" />
      <VozesVitrine :vozes="vozes" />
      <ChamadaVitrine :numeros="numeros" />
    </div>

    <footer class="rodape-vitrine d-grid gap-sx txt-align-center p-i-default m-t-xl">
      <nav class="d-flex flex-wrap justify-center gap-default" aria-label="Páginas abertas">
        <RouterLink v-for="p in PAGINAS_ABERTAS" :key="p.para" :to="p.para">{{ p.rotulo }}</RouterLink>
        <RouterLink to="/instalar">Instalar o app</RouterLink>
        <a :href="mailtoContato('Contato pelo site')">{{ EMAIL_CONTATO }}</a>
      </nav>
      <small class="txt-color-muted">Dados de filmes e séries: TMDB · Dublagem: comunidade e Dublagem Wiki. Must Watch é um projeto independente.</small>
    </footer>
  </div>
</template>

<style scoped>
/* a página começa na borda de cima (o .wrap reserva o espaço do menu, que o visitante não tem) */
.vitrine { position: relative; margin-top: calc(-1 * var(--topo-pagina)); }
.topo-vitrine { position: absolute; top: 0; left: 0; right: 0; z-index: 3; }
.topo-vitrine > div { width: min(1120px, 100%); margin: 0 auto; }
.logo { display: block; height: 32px; width: auto; }
.miolo { width: min(1120px, 100%); margin: 0 auto; }
.rodape-vitrine { width: min(1120px, 100%); margin-inline: auto; }
.rodape-vitrine a { color: var(--muted); font-family: var(--ui); font-size: 13px; text-decoration: none; }
.rodape-vitrine a:hover { color: var(--gold); }
.rodape-vitrine small { font-size: 12px; }
</style>

<style>
/* o título das seções, nos componentes da vitrine (components/vitrine/*) */
.vitrine .titulo-vitrine { font-family: var(--display); font-size: clamp(22px, 3.2vw, 32px); line-height: 1.15; letter-spacing: -0.01em; }
/* a grade dos títulos e das vozes: 8 itens, 4 por linha (2 no celular) */
.vitrine .grade-vitrine { list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
@media (max-width: 640px) { .vitrine .grade-vitrine { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
