<script setup>
/*
 * O fim da página do episódio: o anterior e o próximo, atravessando a temporada
 * (utils/vizinhosEpisodio.js). O nome de cada um vem da lista da temporada (em cache: a mesma
 * da página da temporada); sem ela, só "T1 · E4". Um toque abre o episódio.
 *
 * No PC, ← e → fazem o mesmo (EpisodioView, utils/atalhosEpisodio.js).
 *
 * Maratonando: "Vi este · ir para o próximo" (quando `podeMarcar`: já saiu e não está marcado)
 * avisa a página, que marca este como visto e abre o próximo (EpisodioView, viESeguir).
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { vizinhosDoEpisodio } from '@/utils/vizinhosEpisodio'

const props = defineProps({
  serieId: { type: [Number, String], required: true },
  temporada: { type: Number, required: true },
  episodio: { type: Number, required: true },
  temporadas: { type: Array, default: () => [] }, // [{ season_number, episode_count }]
  podeMarcar: { type: Boolean, default: false },
})
defineEmits(['vi-e-proximo'])

const vizinhos = computed(() => vizinhosDoEpisodio(props))
const nomes = ref({}) // "1:4" → nome
watch(vizinhos, async ({ anterior, proximo }) => {
  const precisam = [...new Set([anterior, proximo].filter(Boolean).map((v) => v.temporada))]
  if (!precisam.length) return
  const { episodiosDaTemporada } = await import('@/services/tmdb/series')
  for (const t of precisam) {
    try {
      const eps = await episodiosDaTemporada(props.serieId, t)
      nomes.value = { ...nomes.value, ...Object.fromEntries(eps.map((e) => [`${t}:${e.numero}`, e.nome])) }
    } catch { /* sem a lista: fica só o número */ }
  }
}, { immediate: true })

const itens = computed(() => [
  vizinhos.value.anterior && { lado: 'anterior', rotulo: 'Anterior', ...vizinhos.value.anterior },
  vizinhos.value.proximo && { lado: 'proximo', rotulo: 'Próximo', ...vizinhos.value.proximo },
].filter(Boolean).map((v) => ({
  ...v,
  nome: nomes.value[`${v.temporada}:${v.episodio}`] || '',
  rota: { name: 'episodio', params: { serieId: props.serieId, temporada: v.temporada, episodio: v.episodio } },
})))
</script>

<template>
  <nav v-if="itens.length" class="navegacao-episodios d-grid gap-default" aria-label="Outros episódios">
    <RouterLink
      v-for="v in itens" :key="v.lado" :to="v.rota"
      :title="`${v.rotulo} episódio (${v.lado === 'anterior' ? '←' : '→'})`"
      :aria-keyshortcuts="v.lado === 'anterior' ? 'ArrowLeft' : 'ArrowRight'"
      class="vizinho d-flex align-center gap-default p-default radius-default" :class="v.lado">
      <IconeApp :nome="v.lado === 'anterior' ? 'seta-esquerda' : 'seta-direita'" class="vizinho-seta" />
      <span class="vizinho-textos d-grid">
        <small>{{ v.rotulo }} · T{{ v.temporada }} · E{{ v.episodio }}</small>
        <strong v-if="v.nome">{{ v.nome }}</strong>
      </span>
    </RouterLink>
    <button v-if="podeMarcar && vizinhos.proximo" type="button" class="btn-secundario medio vi-e-proximo" @click="$emit('vi-e-proximo', vizinhos.proximo)">
      <IconeApp nome="visto-circulo" />Vi este · ir para o próximo
    </button>
  </nav>
</template>

<style scoped>
.navegacao-episodios { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 32px; }
.vizinho {
  border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream); text-decoration: none; transition: border-color 0.15s, background 0.15s;
}
.vizinho:hover { border-color: rgba(var(--gold-rgb), 0.5); background: rgba(var(--gold-rgb), 0.06); }
/* o próximo fica sempre na coluna da direita, com a seta do lado de fora */
.vizinho.proximo { grid-column: 2; flex-direction: row-reverse; text-align: right; }
.vizinho-seta { width: 20px; height: 20px; flex: 0 0 auto; color: var(--gold); }
.vizinho-textos { gap: 4px; min-width: 0; }
.vizinho-textos small { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.vizinho-textos strong { overflow: hidden; font-family: var(--ui); font-size: 0.875rem; text-overflow: ellipsis; white-space: nowrap; }
/* embaixo do próximo; no celular, a largura toda */
.vi-e-proximo { grid-column: 2; justify-self: end; }
@media (max-width: 560px) {
  .navegacao-episodios { gap: 8px; }
  .vi-e-proximo { grid-column: 1 / -1; justify-self: stretch; justify-content: center; }
  .vizinho { padding: 16px 8px; gap: 8px; }
  .vizinho-textos strong { display: -webkit-box; white-space: normal; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  /* o texto do próximo à esquerda, como o do anterior: alinhado à direita, o corte de duas linhas
     perdia as reticências ("Aleijados, Bastardos, e") e os dois cartões ficavam desencontrados */
  .vizinho.proximo { text-align: left; }
}
</style>
