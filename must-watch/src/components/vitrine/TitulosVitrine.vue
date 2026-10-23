<script setup>
/* Em alta e com a dublagem cadastrada: pôsteres que abrem a página do título (aberta). */
import { RouterLink } from 'vue-router'
import { imagem } from '@/services/tmdb/imagens'

defineProps({ titulos: { type: Array, default: () => [] } })
</script>

<template>
  <section v-if="titulos.length" class="d-grid gap-md" aria-labelledby="titulos-titulo">
    <header class="d-grid gap-sx">
      <span class="section-kicker m-0">Em alta, com dublagem</span>
      <h2 id="titulos-titulo" class="m-0 titulo-vitrine">Veja quem dubla o que todo mundo está assistindo</h2>
    </header>
    <ul class="grade-titulos m-0 p-0">
      <li v-for="t in titulos" :key="t.chave">
        <RouterLink :to="`/titulo/${t.tipo}/${t.id}`" class="titulo d-grid gap-sx">
          <img v-surgir class="radius-md" :src="imagem(t.poster, 'c')" :alt="`Pôster de ${t.titulo}`" loading="lazy" />
          <span>{{ t.titulo }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.grade-titulos { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: 16px; }
.titulo { color: var(--cream); text-decoration: none; }
.titulo img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; background: rgba(244, 237, 224, 0.05); transition: transform 0.2s; }
.titulo:hover img, .titulo:focus-visible img { transform: translateY(-4px); }
span { font-family: var(--ui); font-size: 13px; line-height: 1.35; }
</style>
