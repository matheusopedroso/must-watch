<script setup>
/*
 * Vozes em destaque: as com mais títulos no app (com foto primeiro), em cartões com a foto
 * inteira e o nome por cima — cada um leva à página da voz (aberta).
 * Vida: entram em cascata; no hover a foto aproxima e uma "onda de voz" (as barrinhas de um
 * equalizador) começa a tocar ao lado do nome.
 */
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import vRevelar from '@/diretivas/revelar'
import { imagem, srcsetPoster } from '@/services/tmdb/imagens'
import { fotoOk, marcarFotoQuebrada } from '@/utils/fotosQuebradas'
import { rotaPessoa } from '@/utils/rotasPessoa'

defineProps({ vozes: { type: Array, default: () => [] } })
</script>

<template>
  <section v-if="vozes.length" class="d-grid gap-md" aria-labelledby="vozes-titulo">
    <header v-revelar class="d-flex flex-wrap align-center justify-between gap-sx">
      <div class="d-grid gap-sx">
        <span class="section-kicker m-0">Vozes em destaque</span>
        <h2 id="vozes-titulo" class="m-0 titulo-vitrine">Conheça quem está por trás dos personagens</h2>
      </div>
      <RouterLink to="/dubladores" class="tag-credito link alvo-toque">Ver todos os dubladores</RouterLink>
    </header>
    <ul class="grade-vitrine m-0 p-0">
      <li v-for="(v, i) in vozes" :key="v.id" v-revelar="i * 60">
        <RouterLink :to="rotaPessoa(v.id)" class="voz d-grid radius-default">
          <img referrerpolicy="no-referrer" v-if="fotoOk(v.foto)" v-surgir :src="imagem(v.foto, 'c')" :srcset="srcsetPoster(v.foto)" sizes="(max-width: 640px) 45vw, 264px" :alt="v.nome" loading="lazy" @error="marcarFotoQuebrada(v.foto)" />
          <span v-else class="sem-foto d-grid" aria-hidden="true"><IconeApp nome="pessoa" /></span>
          <span class="legenda d-grid p-default">
            <strong class="d-flex align-center gap-sx">
              {{ v.nome }}
              <span class="onda d-flex align-end" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            </strong>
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
  background: rgba(var(--cream-rgb), 0.05); border: 1px solid rgba(var(--cream-rgb), 0.08);
  transition: border-color 0.25s ease, transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.35s ease;
}
.voz img, .sem-foto { position: absolute; inset: 0; width: 100%; height: 100%; }
.voz img { object-fit: cover; object-position: center 20%; transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1), filter 0.3s; filter: saturate(0.9); }
.voz:hover, .voz:focus-visible { border-color: rgba(var(--gold-rgb), 0.45); transform: translateY(-6px); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); }
.voz:hover img, .voz:focus-visible img { transform: scale(1.06); filter: saturate(1.1); }
.sem-foto { place-items: center; }
.sem-foto svg { width: 48px; height: 48px; stroke: var(--muted); stroke-width: 1.4; }
.legenda { position: relative; gap: 4px; background: linear-gradient(180deg, transparent, rgba(var(--ink-rgb), 0.92) 55%); padding-top: 48px; }
strong { font-family: var(--ui); font-size: 15px; line-height: 1.25; }
small { color: rgba(var(--cream-rgb), 0.72); font-size: 12px; }

/* a onda de voz: aparece e "toca" no hover */
.onda { gap: 2px; height: 14px; opacity: 0; transition: opacity 0.2s; }
.onda i { width: 3px; height: 100%; border-radius: 2px; background: var(--gold); transform: scaleY(0.3); transform-origin: bottom; }
.voz:hover .onda, .voz:focus-visible .onda { opacity: 1; }
.voz:hover .onda i, .voz:focus-visible .onda i { animation: onda 0.9s ease-in-out infinite; }
.onda i:nth-child(2) { animation-delay: -0.3s !important; }
.onda i:nth-child(3) { animation-delay: -0.6s !important; }
.onda i:nth-child(4) { animation-delay: -0.15s !important; }
/* scaleY e não height: a animação roda na GPU, sem recalcular o layout a cada quadro */
@keyframes onda { 0%, 100% { transform: scaleY(0.25); } 50% { transform: scaleY(1); } }
@media (prefers-reduced-motion: reduce) {
  .voz:hover, .voz:hover img { transform: none; }
  .voz:hover .onda i { animation: none; transform: scaleY(0.6); }
}
</style>
