<script setup>
/*
 * Um episódio na lista da temporada (temporada/EpisodiosTemporada.vue): a miniatura (com o selo
 * VISTO e a reação), o número, o nome, data · duração · nota, a sinopse em três linhas e o visto
 * no canto. Logo depois de marcar, o "Como foi?" aparece por alguns segundos (utils/reacoes.js).
 * O cartão inteiro abre o episódio; o visto não (fica com o @alternar).
 *   <CartaoEpisodio :episodio="ep" :visto="vistoEp(ep.numero)" :reacao="reacaoEp(ep.numero)"
 *     :reagindo="reagindo === ep.numero" @abrir="…" @alternar="…" @reagir="(id) => …" />
 */
import IconeApp from '@/components/IconeApp.vue'
import ReacoesEpisodio from '@/components/ReacoesEpisodio.vue'
import { imagem, srcsetCena } from '@/services/tmdb/imagens'
import { dataEnxuta } from '@/utils/midia'

defineProps({
  episodio: { type: Object, required: true },
  visto: { type: Boolean, default: false },
  reacao: { type: Object, default: null }, // { id, emoji, rotulo } da reação escolhida
  reagindo: { type: Boolean, default: false }, // acabou de marcar: mostra o "Como foi?"
})
const emit = defineEmits(['abrir', 'alternar', 'reagir'])
</script>

<template>
  <article
    class="episodio-item lista-longa-item"
    role="button"
    tabindex="0"
    @click="emit('abrir')"
    @keydown.enter.prevent="emit('abrir')"
    @keydown.space.prevent="emit('abrir')"
  >
    <div class="episodio-capa">
      <!-- nítida no tamanho do cartão (srcset) e só baixada quando chega perto da tela (lazy) -->
      <img
        v-surgir
        v-if="episodio.imagem"
        :src="imagem(episodio.imagem, 'm')"
        :srcset="srcsetCena(episodio.imagem)"
        sizes="(max-width: 560px) 128px, (max-width: 760px) 100vw, 320px"
        :alt="`${episodio.numero}. ${episodio.nome}`"
        loading="lazy"
        decoding="async"
      />
      <div v-else class="episodio-capa-vazia">E{{ episodio.numero }}</div>
      <span v-if="visto" class="episodio-selo" :title="reacao?.rotulo">{{ reacao?.emoji || '✓' }} VISTO</span>
    </div>
    <div class="episodio-corpo">
      <span class="episodio-meta">EP. {{ episodio.numero }}</span>
      <div class="episodio-titulo">
        <h3>{{ episodio.nome }}</h3>
      </div>
      <!-- data, duração e nota numa linha só, alinhadas pelo centro (a ★ de texto descia) -->
      <div v-if="episodio.data || episodio.duracao || episodio.nota" class="episodio-info d-flex flex-wrap align-center txt-color-muted">
        <span v-if="episodio.data">{{ dataEnxuta(episodio.data) }}</span>
        <span v-if="episodio.duracao">{{ episodio.duracao }} min</span>
        <span v-if="episodio.nota" class="episodio-nota d-flex align-center"><IconeApp nome="estrela" />{{ episodio.nota }}</span>
      </div>
      <!-- acabou de marcar: "Como foi?" por alguns segundos (utils/reacoes.js) -->
      <ReacoesEpisodio
        v-if="reagindo"
        class="episodio-reacoes"
        compacta
        :valor="reacao?.id || null"
        @escolher="emit('reagir', $event)"
      />
    </div>
    <!-- fora do corpo: no celular ocupa a largura toda do cartão, embaixo da miniatura -->
    <p class="episodio-sinopse">{{ episodio.sinopse || 'Sinopse ainda não disponível.' }}</p>
    <!-- visto: no canto de cima à direita do cartão -->
    <button
      class="botao-redondo episodio-olho"
      :class="{ on: visto }"
      :aria-label="visto ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
      :title="visto ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
      @click.stop="emit('alternar')"
    >
      <svg class="traco" v-if="visto" viewBox="0 0 24 24" aria-hidden="true"><path class="check" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
      <IconeApp nome="olho" v-else />
    </button>
  </article>
</template>

<style scoped>
.episodio-item {
  --altura-estimada: 180px; /* lista longa: altura reservada antes de desenhar (no celular compacto, menos) */
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas: 'capa corpo' 'capa sinopse';
  gap: 0 16px;
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  border-radius: 16px;
  background: rgba(var(--cream-rgb), 0.025);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.episodio-item:hover, .episodio-item:focus-visible {
  background: rgba(var(--cream-rgb), 0.055);
  border-color: rgba(var(--cream-rgb), 0.16);
  transform: translateY(-1px);
  outline: none;
}
.episodio-item.destacado {
  border-color: rgba(var(--gold-rgb), 0.72);
  box-shadow: 0 0 0 2px rgba(var(--gold-rgb), 0.14), 0 14px 36px rgba(0, 0, 0, 0.24);
}
.episodio-capa {
  position: relative;
  min-height: 112px;
  background: var(--ink-2);
}
.episodio-capa img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 112px;
  object-fit: cover;
}
.episodio-capa-vazia {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-height: 112px;
  color: var(--muted);
  font-family: var(--display);
  font-size: 1.4rem;
}
.episodio-selo {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 4px 8px;
  border-radius: 7px;
  background: var(--teal);
  color: var(--sobre-teal);
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.1em;
}
.episodio-capa { grid-area: capa; }
.episodio-corpo {
  grid-area: corpo;
  padding: 16px 56px 8px 0; /* à direita, o espaço do visto (o texto não passa por baixo) */
  text-align: left;
}
.episodio-meta {
  display: block;
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.episodio-corpo h3 {
  margin: 8px 0 4px;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.15rem;
}
.episodio-sinopse {
  grid-area: sinopse;
  margin: 0;
  padding: 0 16px 16px 0;
  color: rgba(var(--cream-rgb), 0.66);
  font-size: 12.5px;
  line-height: 1.62;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.episodio-titulo { margin: 8px 0; }
.episodio-titulo h3 { margin: 0; min-width: 0; }
.episodio-item { position: relative; }
.episodio-olho {
  position: absolute;
  top: 16px;
  right: 16px;
  margin: 0;
}
.episodio-olho.on {
  background: var(--teal);
}
.episodio-olho .check {
  stroke: var(--sobre-teal);
  stroke-width: 2.6;
}
.episodio-info { gap: 0 16px; overflow: hidden; font-size: 12px; line-height: 16px; }
/* separador "·" no meio do espaço antes de cada item; o do primeiro de cada linha fica fora da
   caixa e é cortado (overflow) — se a linha quebrar, ela não começa com um "·" solto */
.episodio-info > span { position: relative; }
.episodio-info > span::before { content: '·'; position: absolute; left: -10px; color: var(--muted); font-weight: 400; }
.episodio-nota { color: var(--gold); font-weight: 700; }
.episodio-nota svg { width: 12px; height: 12px; margin-right: 4px; fill: currentColor; stroke: none; }
@media (max-width: 760px) {
  .episodio-item { grid-template-columns: 1fr; grid-template-rows: none; grid-template-areas: 'capa' 'corpo' 'sinopse'; gap: 0; }
  .episodio-capa { min-height: 170px; }
  .episodio-capa img, .episodio-capa-vazia { min-height: 170px; }
  .episodio-corpo { padding: 16px 16px 8px; }
  .episodio-sinopse { padding: 0 16px 16px; }
}
/*
 * celular: cartão compacto — miniatura 16:9 + número, data, duração e nota + o nome (com o olho) na
 * primeira linha; a sinopse embaixo, na largura toda (antes ficava espremida ao lado da imagem).
 * Antes cada episódio era a cena na largura toda + o texto (16 episódios ≈ 5.500px de página).
 */
@media (max-width: 560px) {
  .episodio-item {
    --altura-estimada: 136px;
    grid-template-columns: 128px minmax(0, 1fr);
    grid-template-areas: 'capa corpo' 'sinopse sinopse';
    gap: 8px 16px;
    padding: 8px 8px 16px;
    border-radius: 16px;
  }
  .episodio-capa { aspect-ratio: 16 / 9; overflow: hidden; border-radius: 8px; }
  .episodio-capa, .episodio-capa img, .episodio-capa-vazia { min-height: 0; }
  .episodio-capa-vazia { font-size: 1rem; }
  .episodio-selo { left: 4px; bottom: 4px; padding: 2px 4px; }
  /* número, nome e a linha de data/duração/nota juntos, no meio da altura da miniatura */
  .episodio-corpo { align-self: center; padding: 0; }
  /* o visto fica no canto: só o número e o nome (na altura dele) abrem espaço */
  .episodio-meta, .episodio-titulo { padding-right: 32px; }
  .episodio-olho { top: 8px; right: 8px; }
  .episodio-meta { font-size: 10.5px; }
  .episodio-corpo h3 {
    font-size: 0.95rem; line-height: 1.25;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .episodio-sinopse { padding: 0 8px; font-size: 12px; line-height: 1.5; -webkit-line-clamp: 2; }
}
</style>
