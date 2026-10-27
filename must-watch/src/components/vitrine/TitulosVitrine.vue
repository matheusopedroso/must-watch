<script setup>
/*
 * Em alta e com a dublagem cadastrada: pôsteres que abrem a página do título (aberta).
 * Vida: entram em cascata; no hover o pôster sobe, um brilho passa por ele e aparece o
 * "Ver quem dubla" no pé.
 */
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import vRevelar from '@/diretivas/revelar'
import { imagem, srcsetPoster } from '@/services/tmdb/imagens'

defineProps({ titulos: { type: Array, default: () => [] } })
</script>

<template>
  <section v-if="titulos.length" class="d-grid gap-md" aria-labelledby="titulos-titulo">
    <header v-revelar class="d-grid gap-sx">
      <span class="section-kicker m-0">Em alta, com dublagem</span>
      <h2 id="titulos-titulo" class="m-0 titulo-vitrine">Veja quem dubla o que todo mundo está assistindo</h2>
    </header>
    <ul class="grade-vitrine m-0 p-0">
      <li v-for="(t, i) in titulos" :key="t.chave" v-revelar="i * 60">
        <RouterLink :to="`/titulo/${t.tipo}/${t.id}`" class="titulo d-grid gap-sx">
          <span class="capa radius-default">
            <!-- o tamanho certo para a coluna (4 por linha; 2 no celular), não sempre o de 342 px -->
            <img v-surgir :src="imagem(t.poster, 'c')" :srcset="srcsetPoster(t.poster)" sizes="(max-width: 640px) 45vw, 264px" :alt="`Pôster de ${t.titulo}`" loading="lazy" />
            <span class="ver d-flex align-center gap-sx radius-pilula"><IconeApp nome="microfone" />Ver quem dubla</span>
          </span>
          <span class="nome">{{ t.titulo }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.titulo { color: var(--cream); text-decoration: none; }
.capa {
  position: relative; display: block; overflow: hidden; aspect-ratio: 2 / 3; background: rgba(var(--cream-rgb), 0.05);
  box-shadow: 0 0 0 1px rgba(var(--cream-rgb), 0.06); transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.35s ease;
}
.capa img { width: 100%; height: 100%; object-fit: cover; }
/* o brilho que atravessa o pôster no hover */
.capa::after {
  content: ''; position: absolute; inset: 0; pointer-events: none; transform: translateX(-120%);
  background: linear-gradient(105deg, transparent 35%, rgba(255, 255, 255, 0.18) 50%, transparent 65%);
}
.ver {
  position: absolute; left: 50%; bottom: 16px; padding: 8px 16px; white-space: nowrap;
  background: rgba(var(--ink-rgb), 0.85); border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700; backdrop-filter: blur(8px);
  opacity: 0; transform: translate(-50%, 12px); transition: opacity 0.25s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}
.ver svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.titulo:hover .capa, .titulo:focus-visible .capa { transform: translateY(-6px); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(var(--gold-rgb), 0.45); }
.titulo:hover .capa::after, .titulo:focus-visible .capa::after { transform: translateX(120%); transition: transform 0.8s ease; }
.titulo:hover .ver, .titulo:focus-visible .ver { opacity: 1; transform: translate(-50%, 0); }
.nome { font-family: var(--ui); font-size: 13px; line-height: 1.35; transition: color 0.2s; }
.titulo:hover .nome { color: var(--gold); }
@media (prefers-reduced-motion: reduce) {
  .titulo:hover .capa { transform: none; }
  .titulo:hover .capa::after { transition: none; }
}
</style>
