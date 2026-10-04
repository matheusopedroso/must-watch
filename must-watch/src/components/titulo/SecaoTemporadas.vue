<script setup>
/* Temporadas da série em cartões; cada um abre a página da temporada (episódios e elenco). */
import { RouterLink } from 'vue-router'
import { imagem } from '@/services/tmdb'

defineProps({
  serieId: { type: [Number, String], required: true },
  posterSerie: { type: String, default: '' },
  temporadas: { type: Array, default: () => [] },       // [{ numero, nome, poster, episodios }]
  progresso: { type: Map, default: () => new Map() },   // numero -> { vistos, lancados, completa }
})
</script>

<template>
  <section v-if="temporadas.length" class="temporadas-secao">
    <h2 class="temporadas-titulo">{{ temporadas.length }} {{ temporadas.length === 1 ? 'Temporada' : 'Temporadas' }}</h2>
    <div class="temporadas-grade">
      <RouterLink
        v-for="t in temporadas"
        :key="t.numero"
        class="temporada-cartao"
        :to="{ name: 'temporada', params: { serieId, temporada: t.numero } }"
      >
        <span class="temporada-capa">
          <img v-if="t.poster || posterSerie" :src="imagem(t.poster || posterSerie, 'm')" :alt="t.nome" loading="lazy" />
          <span v-if="progresso.get(t.numero)?.vistos" class="temporada-progresso" :class="{ completa: progresso.get(t.numero).completa }">
            {{ progresso.get(t.numero).completa ? '✓ Vista' : `${progresso.get(t.numero).vistos}/${progresso.get(t.numero).lancados}` }}
          </span>
        </span>
        <span class="temporada-nome">{{ t.nome || `Temporada ${t.numero}` }}</span>
        <span class="temporada-sub">
          {{ progresso.get(t.numero)?.lancados === 0 ? 'Em breve' : `${t.episodios} ${t.episodios === 1 ? 'episódio' : 'episódios'}` }}
        </span>
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
/* temporadas: grade de cartões (cada um abre a página da temporada) */
.temporadas-secao { margin-top: 34px; padding-top: 28px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.temporadas-titulo { margin: 0 0 14px; font-family: var(--display); font-size: 18px; font-weight: 700; }
.temporadas-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; }
.temporada-cartao { display: grid; gap: 4px; color: inherit; text-decoration: none; }
.temporada-capa {
  position: relative; display: block; aspect-ratio: 2 / 3; overflow: hidden; border-radius: 10px;
  background: var(--ink-2); border: 1px solid rgba(244, 237, 224, 0.08); transition: border-color 0.2s, transform 0.2s;
}
.temporada-capa img { width: 100%; height: 100%; object-fit: cover; display: block; }
.temporada-cartao:hover .temporada-capa, .temporada-cartao:focus-visible .temporada-capa { border-color: rgba(232, 184, 75, 0.6); transform: translateY(-2px); }
.temporada-cartao:focus-visible { outline: none; }
.temporada-progresso {
  position: absolute; left: 8px; bottom: 8px; padding: 3px 8px; border-radius: 999px;
  background: rgba(10, 8, 5, 0.82); color: var(--cream); font-family: var(--ui); font-size: 10px; font-weight: 800;
}
.temporada-progresso.completa { background: var(--teal); color: #08201d; }
.temporada-nome { margin-top: 6px; font-family: var(--ui); font-size: 14px; font-weight: 600; }
.temporada-sub { color: var(--muted); font-family: var(--ui); font-size: 11.5px; font-weight: 600; }
@media (max-width: 560px) { .temporadas-grade { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; }
}
</style>
