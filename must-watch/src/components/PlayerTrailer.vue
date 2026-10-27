<script setup>
/*
 * Player do trailer (YouTube, domínio sem cookies), aberto pelo TrailerTitulo — e dos filmes em
 * domínio público (o player do Internet Archive, `embed` em ui.trailer; AssistirDominioPublico.vue).
 * Com `video`, toca no <video> do app, com a legenda em português (.vtt do próprio site; o
 * `atraso` empurra as falas na hora, para encaixar na cópia) — o iframe do Archive não aceita
 * legenda de fora.
 *   grande: janela por cima da página (rolagem travada)
 *   mini:   fixo no canto inferior direito, a página rola e dá para trocar de tela sem parar o vídeo
 * Vira mini ao tocar em "Minimizar", ao rolar a página com o trailer aberto e ao sair da tela.
 * O <iframe> é sempre o mesmo elemento (só muda a classe): trocar de tamanho não reinicia o vídeo.
 * PiP do sistema: o próprio player do YouTube oferece onde o navegador deixa (Safari no iPhone,
 * pelo menu do vídeo no Chrome); de fora do iframe não dá para acionar.
 */
import IconeApp from '@/components/IconeApp.vue'
import { onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { onKeyStroke } from '@vueuse/core'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const route = useRoute()
const mini = ref(false)

const player = (t) => t.embed || `https://www.youtube-nocookie.com/embed/${t.chave}?autoplay=1&rel=0&modestbranding=1&playsinline=1`

/* a legenda do clássico: ligada de cara e, se o filme pede, com as falas deslocadas */
function prepararLegenda(evento) {
  const faixa = evento.target.track
  faixa.mode = 'showing'
  const atraso = Number(ui.trailer?.atraso) || 0
  if (!atraso || faixa.deslocada) return
  for (const fala of Array.from(faixa.cues || [])) { fala.startTime += atraso; fala.endTime += atraso }
  faixa.deslocada = true
}

const minimizar = () => { mini.value = true }
const expandir = () => { mini.value = false }
const fechar = () => ui.fecharTrailer()

// outro trailer: abre grande de novo
watch(() => ui.trailer?.chave, () => { mini.value = false })
// saiu da tela com ele grande: continua tocando no canto
watch(() => route.path, minimizar)
onKeyStroke('Escape', () => { if (!mini.value) fechar() })

// rolagem da página travada só com a janela grande
watchEffect(() => { document.body.style.overflow = mini.value ? '' : 'hidden' })
onBeforeUnmount(() => { document.body.style.overflow = '' })
</script>

<template>
  <Teleport to="body">
    <div
      class="player-trailer"
      :class="{ mini }"
      role="dialog"
      :aria-modal="!mini"
      :aria-label="`${ui.trailer.nome} — ${ui.trailer.titulo}`"
    >
      <!-- fundo da janela grande: tocar fecha; rolar (roda do mouse ou dedo) minimiza -->
      <div v-if="!mini" class="fundo" @click="fechar" @wheel.passive="minimizar" @touchmove.passive="minimizar" />

      <div class="caixa">
        <div class="barra d-flex align-center justify-between gap-sx">
          <span class="textos">
            <strong>{{ ui.trailer.nome }}</strong>
            <small>{{ [ui.trailer.titulo, ui.trailer.rotulo].filter(Boolean).join(' · ') }}</small>
          </span>
          <span class="d-flex align-center gap-sx">
            <button
              type="button"
              class="botao-barra d-grid grid-center radius-full"
              :aria-label="mini ? 'Abrir o vídeo em tamanho grande' : 'Minimizar no canto da tela'"
              :title="mini ? 'Aumentar' : 'Minimizar'"
              @click="mini ? expandir() : minimizar()"
            >
              <svg v-if="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6" /><path d="M10 20H4v-6" /><path d="m20 4-7 7" /><path d="m4 20 7-7" /></svg>
              <svg v-else viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><rect x="12" y="12" width="7" height="5" rx="1" /></svg>
            </button>
            <button type="button" class="botao-barra d-grid grid-center radius-full" aria-label="Fechar o vídeo" title="Fechar" @click="fechar">
              <IconeApp nome="fechar" />
            </button>
          </span>
        </div>
        <div class="tela">
          <video
            v-if="ui.trailer.video"
            :key="ui.trailer.chave"
            :src="ui.trailer.video"
            controls
            autoplay
            playsinline
            preload="metadata"
            :aria-label="ui.trailer.nome"
          >
            <track v-if="ui.trailer.legenda" kind="subtitles" srclang="pt-BR" label="Português" :src="ui.trailer.legenda" default @load="prepararLegenda" />
          </video>
          <iframe
            v-else
            :key="ui.trailer.chave"
            :src="player(ui.trailer)"
            :title="`${ui.trailer.nome} — ${ui.trailer.titulo}`"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowfullscreen
            referrerpolicy="strict-origin-when-cross-origin"
          ></iframe>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* grande: janela no meio da tela */
.player-trailer {
  position: fixed;
  inset: 0;
  z-index: 400;
  display: grid;
  place-items: center;
  padding: 16px;
  pointer-events: none;
}
.fundo {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.82);
  pointer-events: auto;
  animation: aparecer 0.2s ease-out;
}
.caixa {
  position: relative;
  display: grid;
  gap: 8px;
  width: min(1000px, 100%);
  pointer-events: auto;
}
.barra { min-width: 0; }
.textos { display: grid; min-width: 0; }
.textos strong,
.textos small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.textos strong { color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 700; }
.textos small { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 600; }
.botao-barra {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  border: 1px solid rgba(var(--cream-rgb), 0.2);
  background: rgba(var(--ink-rgb), 0.8);
  color: var(--cream);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}
.botao-barra:hover { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.botao-barra svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.tela { position: relative; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 16px; background: #000; }
iframe, video { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: #000; }
/* legenda: a fonte do app, fundo escuro discreto */
video::cue { background: rgba(var(--veu-rgb), 0.72); color: var(--cream); font-family: var(--ui), system-ui, sans-serif; line-height: 1.35; }

/* mini: no canto inferior direito, a página continua rolando */
.player-trailer.mini {
  inset: auto 16px 16px auto;
  z-index: 300;
  display: block;
  padding: 0;
}
.mini .caixa {
  width: 360px;
  padding: 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  border-radius: 16px;
  background: rgba(var(--vidro-rgb), 0.96);
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.55);
  animation: subir-mini 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}
.mini .barra { padding-left: 8px; }
.mini .textos strong { font-size: 12px; }
.mini .tela { border-radius: 8px; }
/* celular: acima da barra de baixo */
@media (max-width: 760px) {
  .player-trailer.mini { inset: auto 8px calc(env(safe-area-inset-bottom) + 88px) auto; }
  .mini .caixa { width: min(280px, calc(100vw - 16px)); }
}
@keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
@keyframes subir-mini { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .fundo, .mini .caixa { animation: none; }
}
</style>
