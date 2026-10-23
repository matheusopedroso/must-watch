<script setup>
/* O que o app faz, em cartões (textos em utils/vitrine.js, os mesmos do HTML do servidor). */
import IconeApp from '@/components/IconeApp.vue'
import { RECURSOS } from '@/utils/vitrine'
</script>

<template>
  <section class="d-grid gap-md" aria-labelledby="recursos-titulo">
    <header class="d-grid gap-sx txt-align-center">
      <span class="section-kicker m-0">O que dá para fazer</span>
      <h2 id="recursos-titulo" class="m-0 titulo-vitrine">Filmes e séries com a dublagem brasileira no centro</h2>
    </header>
    <ul class="grade-recursos m-0 p-0">
      <li v-for="r in RECURSOS" :key="r.titulo" class="recurso d-grid gap-sx p-sm radius-md">
        <span class="icone d-grid radius-md"><IconeApp :nome="r.icone" /></span>
        <h3 class="m-0">{{ r.titulo }}</h3>
        <p class="m-0 txt-color-muted">{{ r.texto }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.grade-recursos { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.recurso { align-content: start; background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08); }
.icone { place-items: center; width: 40px; height: 40px; background: rgba(var(--gold-rgb), 0.12); }
.icone svg { width: 22px; height: 22px; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
h3 { font-family: var(--display); font-size: 17px; }
p { font-size: 14px; line-height: 1.55; }
</style>
