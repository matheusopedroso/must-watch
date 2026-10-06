<script setup>
/* Temporadas da série em cartões; cada um abre a página da temporada (episódios e elenco). */
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import { episodiosDaTemporada, imagem } from '@/services/tmdb'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  serie: { type: Object, required: true },               // a série (para gravar no histórico)
  serieId: { type: [Number, String], required: true },
  posterSerie: { type: String, default: '' },
  temporadas: { type: Array, default: () => [] },       // [{ numero, nome, poster, episodios }]
  progresso: { type: Map, default: () => new Map() },   // numero -> { vistos, lancados, completa }
})

const historico = useHistoricoStore()
const ui = useUiStore()

/*
 * Marcar/desmarcar a temporada inteira direto do cartão, sem abrir a página dela.
 * Busca os episódios (1 consulta ao TMDB, em cache) e marca só os já lançados.
 */
const marcando = ref(null) // número da temporada em andamento
async function alternarTemporada(t) {
  if (marcando.value) return
  if (!(await ui.exigirLogin('visto', () => alternarTemporada(t)))) return
  marcando.value = t.numero
  try {
    const hoje = new Date().toISOString().slice(0, 10)
    const lancados = (await episodiosDaTemporada(Number(props.serieId), t.numero)).filter((e) => !e.data || e.data <= hoje)
    if (!lancados.length) {
      ui.avisar('Esta temporada ainda não tem episódios lançados')
      return
    }
    const completa = Boolean(props.progresso.get(t.numero)?.completa)
    await historico.alternarTemporada(props.serie.chave, t.numero, lancados, props.serie, completa)
    ui.avisar(completa ? `${t.nome || `Temporada ${t.numero}`} desmarcada` : `${t.nome || `Temporada ${t.numero}`} marcada como vista ✓`)
  } catch {
    ui.avisar('Não foi possível marcar agora')
  } finally {
    marcando.value = null
  }
}
</script>

<template>
  <section v-if="temporadas.length" class="temporadas-secao">
    <h2 class="temporadas-titulo">{{ temporadas.length }} {{ temporadas.length === 1 ? 'Temporada' : 'Temporadas' }}</h2>
    <!-- trilho: com muitas temporadas ocupa uma linha só (antes era uma grade) -->
    <TrilhoComSetas largura="150px" largura-movel="118px" espaco="16px" espaco-movel="12px" rotulo="Temporadas">
      <RouterLink
        v-for="t in temporadas"
        :key="t.numero"
        class="temporada-cartao"
        :to="{ name: 'temporada', params: { serieId, temporada: t.numero } }"
      >
        <span class="temporada-capa">
          <img v-surgir v-if="t.poster || posterSerie" :src="imagem(t.poster || posterSerie, 'm')" :alt="t.nome" loading="lazy" />
          <button
            v-if="progresso.get(t.numero)?.lancados !== 0"
            class="temporada-marcar"
            :class="{ ativa: progresso.get(t.numero)?.completa, girando: marcando === t.numero }"
            type="button"
            :disabled="marcando === t.numero"
            :title="progresso.get(t.numero)?.completa ? 'Desmarcar temporada' : 'Marcar a temporada inteira como vista'"
            :aria-label="progresso.get(t.numero)?.completa ? 'Desmarcar temporada' : 'Marcar temporada como vista'"
            @click.prevent.stop="alternarTemporada(t)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4L18 8.5" /></svg>
          </button>
          <span v-if="progresso.get(t.numero)?.vistos" class="temporada-progresso" :class="{ completa: progresso.get(t.numero).completa }">
            {{ progresso.get(t.numero).completa ? '✓ Vista' : `${progresso.get(t.numero).vistos}/${progresso.get(t.numero).lancados}` }}
          </span>
        </span>
        <span class="temporada-nome">{{ t.nome || `Temporada ${t.numero}` }}</span>
        <span class="temporada-sub">
          {{ progresso.get(t.numero)?.lancados === 0 ? 'Em breve' : `${t.episodios} ${t.episodios === 1 ? 'episódio' : 'episódios'}` }}
        </span>
      </RouterLink>
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
/* temporadas: grade de cartões (cada um abre a página da temporada) */
.temporadas-secao { margin-top: 34px; padding-top: 28px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.temporadas-titulo { margin: 0 0 14px; font-family: var(--display); font-size: 18px; font-weight: 700; }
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
@media (max-width: 560px) { }
.temporada-marcar {
  position: absolute; top: 8px; right: 8px; z-index: 1; width: 32px; height: 32px; display: grid; place-items: center;
  border-radius: 50%; border: 1px solid rgba(244, 237, 224, 0.25); background: rgba(10, 8, 5, 0.72); color: var(--cream);
  cursor: pointer; backdrop-filter: blur(4px); transition: background 0.2s, color 0.2s, transform 0.2s;
}
.temporada-marcar:hover:not(:disabled) { transform: scale(1.06); border-color: var(--teal); }
.temporada-marcar.ativa { background: var(--teal); border-color: var(--teal); color: #08201d; }
.temporada-marcar.girando { opacity: 0.6; cursor: default; }
.temporada-marcar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
</style>
