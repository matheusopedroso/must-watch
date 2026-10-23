<script setup>
/*
 * Vozes em destaque: as com mais títulos no app (com foto primeiro), em cartões com a foto
 * inteira e o nome por cima — cada um leva à página da voz (aberta).
 */
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import { rotaPessoa } from '@/utils/rotasPessoa'

defineProps({ vozes: { type: Array, default: () => [] } })
</script>

<template>
  <section v-if="vozes.length" class="d-grid gap-md" aria-labelledby="vozes-titulo">
    <header class="d-flex flex-wrap align-center justify-between gap-sx">
      <div class="d-grid gap-sx">
        <span class="section-kicker m-0">Vozes em destaque</span>
        <h2 id="vozes-titulo" class="m-0 titulo-vitrine">Conheça quem está por trás dos personagens</h2>
      </div>
      <RouterLink to="/dubladores" class="tag-credito link alvo-toque">Ver todos os dubladores</RouterLink>
    </header>
    <ul class="grade-vitrine m-0 p-0">
      <li v-for="v in vozes" :key="v.id">
        <RouterLink :to="rotaPessoa(v.id)" class="voz d-grid radius-default">
          <img v-if="v.foto" v-surgir :src="imagem(v.foto, 'c')" :alt="v.nome" loading="lazy" />
          <span v-else class="sem-foto d-grid" aria-hidden="true"><IconeApp nome="pessoa" /></span>
          <span class="legenda d-grid p-default">
            <strong>{{ v.nome }}</strong>
            <small>{{ v.obras }} {{ v.obras === 1 ? 'título' : 'títulos' }}</small>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* a foto ocupa o cartão inteiro (por trás); o nome fica no pé, por cima */
.voz {
  position: relative; overflow: hidden; aspect-ratio: 3 / 4; align-content: end; color: var(--cream); text-decoration: none;
  background: rgba(244, 237, 224, 0.05); border: 1px solid rgba(244, 237, 224, 0.08);
}
.voz img, .sem-foto { position: absolute; inset: 0; width: 100%; height: 100%; }
.voz img { object-fit: cover; object-position: center 20%; transition: transform 0.3s ease; }
.voz:hover img, .voz:focus-visible img { transform: scale(1.04); }
.voz:hover, .voz:focus-visible { border-color: rgba(var(--gold-rgb), 0.45); }
.sem-foto { place-items: center; }
.sem-foto svg { width: 48px; height: 48px; fill: none; stroke: var(--muted); stroke-width: 1.4; }
.legenda { position: relative; gap: 4px; background: linear-gradient(180deg, transparent, rgba(20, 16, 10, 0.92) 55%); padding-top: 48px; }
strong { font-family: var(--ui); font-size: 15px; line-height: 1.25; }
small { color: rgba(246, 239, 221, 0.72); font-size: 12px; }
</style>
