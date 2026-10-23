<script setup>
/*
 * Vitrine: a "/" de quem ainda não está no beta (views/InicioView.vue escolhe). Apresenta o app,
 * mostra o que já tem dentro (vozes e títulos em alta com dublagem, que abrem as páginas abertas)
 * e leva ao convite. O Google lê a mesma apresentação no HTML do build (vite.config.js →
 * vitrineNoHtml, utils/paginaServidor.js). Dados: composables/useVitrine.js.
 */
import { computed, onMounted } from 'vue'
import { useWindowScroll } from '@vueuse/core'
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

// o topo fica fixo e ganha fundo ao rolar; passado o primeiro bloco, aparece o "Pedir convite" nele
const { y } = useWindowScroll()
const rolou = computed(() => y.value > 24)
const passouTopo = computed(() => y.value > 520)

// a abertura (AberturaApp) espera a Início ficar pronta; aqui não há o que esperar
const ui = useUiStore()
onMounted(() => { ui.inicioPronto = true })
</script>

<template>
  <div class="vitrine">
    <!-- fixo por cima do topo (o fundo de pôsteres vai até a borda de cima); ganha fundo ao rolar -->
    <header class="topo-vitrine p-i-default" :class="{ rolou }">
      <div class="d-flex align-center justify-between gap-default">
        <RouterLink to="/" aria-label="Must Watch, início"><img src="/must-watch-logo.svg" alt="Must Watch" class="logo" width="74" height="32" /></RouterLink>
        <div class="d-flex align-center gap-sx">
          <Transition name="aparece">
            <RouterLink v-if="passouTopo" class="btn primary radius-md small" :to="{ name: 'entrar', query: { lista: '1' } }">Pedir convite</RouterLink>
          </Transition>
          <RouterLink class="btn contorno radius-md small" :to="{ name: 'entrar' }">Entrar</RouterLink>
        </div>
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
.topo-vitrine {
  position: fixed; top: 0; left: 0; right: 0; z-index: 40; padding-block: 16px;
  transition: background 0.3s ease, padding 0.3s ease, box-shadow 0.3s ease, backdrop-filter 0.3s;
}
.topo-vitrine.rolou {
  padding-block: 8px; background: rgba(20, 16, 10, 0.78); box-shadow: 0 1px 0 rgba(244, 237, 224, 0.08);
  backdrop-filter: blur(14px) saturate(1.2); -webkit-backdrop-filter: blur(14px) saturate(1.2);
}
.topo-vitrine > div { width: min(1120px, 100%); margin: 0 auto; }
.aparece-enter-active, .aparece-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.aparece-enter-from, .aparece-leave-to { opacity: 0; transform: translateY(-6px); }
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

/* v-revelar (diretivas/revelar.js): sobe e aparece ao chegar na tela, com o atraso da cascata.
   `translate` (e não `transform`): o hover dos cartões usa transform e os dois não brigam */
.vitrine .revela {
  opacity: 0; translate: 0 24px;
  transition: opacity 0.6s ease var(--atraso, 0ms), translate 0.7s cubic-bezier(0.22, 1, 0.36, 1) var(--atraso, 0ms);
}
.vitrine .revela.revelado { opacity: 1; translate: 0 0; }

/* o brilho que passa de tempos em tempos pelo botão principal */
.vitrine .brilho { position: relative; overflow: hidden; isolation: isolate; }
.vitrine .brilho::after {
  content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; transform: translateX(-120%);
  background: linear-gradient(105deg, transparent 30%, rgba(255, 255, 255, 0.45) 50%, transparent 70%);
  animation: brilho-passa 4.5s ease-in-out 1.5s infinite;
}
@keyframes brilho-passa { 0%, 60% { transform: translateX(-120%); } 85%, 100% { transform: translateX(120%); } }
@media (prefers-reduced-motion: reduce) {
  .vitrine .revela { opacity: 1; translate: none; transition: none; }
  .vitrine .brilho::after { animation: none; }
}
</style>
