<script setup>
/*
 * O que o app faz, em cartões (textos em utils/vitrine.js, os mesmos do HTML do servidor).
 * Vida: os cartões entram em cascata ao chegar na tela, e uma luz dourada segue o ponteiro
 * por dentro do cartão (só a posição numa variável CSS: nada de redesenho em JavaScript).
 */
import IconeApp from '@/components/IconeApp.vue'
import vRevelar from '@/diretivas/revelar'
import { RECURSOS } from '@/utils/vitrine'

function luz(evento) {
  const el = evento.currentTarget
  const caixa = el.getBoundingClientRect()
  el.style.setProperty('--luz-x', `${evento.clientX - caixa.left}px`)
  el.style.setProperty('--luz-y', `${evento.clientY - caixa.top}px`)
}
</script>

<template>
  <section id="o-que-faz" class="d-grid gap-md" aria-labelledby="recursos-titulo">
    <header v-revelar class="d-grid gap-sx txt-align-center">
      <span class="section-kicker m-0">O que dá para fazer</span>
      <h2 id="recursos-titulo" class="m-0 titulo-vitrine">Filmes e séries com a dublagem brasileira no centro</h2>
    </header>
    <ul class="grade-recursos m-0 p-0">
      <li v-for="(r, i) in RECURSOS" :key="r.titulo" v-revelar="i * 70" class="recurso d-grid gap-sx p-sm radius-md" @pointermove="luz">
        <span class="icone d-grid radius-md"><IconeApp :nome="r.icone" /></span>
        <h3 class="m-0">{{ r.titulo }}</h3>
        <p class="m-0 txt-color-muted">{{ r.texto }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
#o-que-faz { scroll-margin-top: 88px; }
.grade-recursos { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.recurso {
  position: relative; overflow: hidden; align-content: start;
  background: rgba(var(--cream-rgb), 0.035); border: 1px solid rgba(var(--cream-rgb), 0.08);
  /* a entrada (v-revelar: opacity e translate, com o atraso da cascata) e o hover (transform) */
  transition: border-color 0.25s ease, transform 0.25s ease,
    opacity 0.6s ease var(--atraso, 0ms), translate 0.7s cubic-bezier(0.22, 1, 0.36, 1) var(--atraso, 0ms);
}
/* a luz que segue o ponteiro */
.recurso::before {
  content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.3s ease;
  background: radial-gradient(260px circle at var(--luz-x, 50%) var(--luz-y, 50%), rgba(var(--gold-rgb), 0.14), transparent 65%);
}
.recurso:hover { border-color: rgba(var(--gold-rgb), 0.3); transform: translateY(-4px); }
.recurso:hover::before { opacity: 1; }
.icone { position: relative; place-items: center; width: 40px; height: 40px; background: rgba(var(--gold-rgb), 0.12); transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.25s; }
.icone svg { width: 22px; height: 22px; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.recurso:hover .icone { transform: scale(1.12) rotate(-6deg); background: rgba(var(--gold-rgb), 0.2); }
h3 { position: relative; font-family: var(--display); font-size: 17px; }
p { position: relative; font-size: 14px; line-height: 1.55; }
@media (prefers-reduced-motion: reduce) {
  .recurso:hover, .recurso:hover .icone { transform: none; }
}
</style>
