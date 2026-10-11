<script setup>
/*
 * Seção "Imagens" (página do título e do episódio): até 10 cenas sem texto num trilho; tocar abre
 * grande, numa janela por cima da página (como o trailer), com setas, teclado (← → Esc), arrastar
 * para o lado no celular e o contador "3 / 10".
 * As imagens vêm na mesma consulta dos detalhes (nada a mais no TMDB, nada no Firestore); as
 * miniaturas carregam só quando o trilho aparece e a grande só ao abrir (e a vizinha, para a
 * próxima já estar pronta).
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  imagens: { type: Array, default: () => [] }, // caminhos do TMDB
  titulo: { type: String, default: '' },
  episodio: { type: Boolean, default: false }, // fotos de episódio só têm 185, 300 e original
})

const MINIMO = 3
const BASE = 'https://image.tmdb.org/t/p/'
const miniatura = (c) => `${BASE}w300${c}`
const grande = (c) => `${BASE}${props.episodio ? 'original' : 'w1280'}${c}`

const lista = computed(() => props.imagens.filter(Boolean))
const aberta = ref(null) // índice da imagem aberta
const atual = computed(() => (aberta.value === null ? null : lista.value[aberta.value]))

function abrir(i) {
  aberta.value = i
  document.body.style.overflow = 'hidden'
}
function fechar() {
  aberta.value = null
  document.body.style.overflow = ''
}
function ir(passo) {
  if (aberta.value === null) return
  const total = lista.value.length
  aberta.value = (aberta.value + passo + total) % total
}
// a próxima e a anterior já ficam baixadas
watch(aberta, (i) => {
  if (i === null) return
  const total = lista.value.length
  for (const j of [i + 1, i - 1]) new Image().src = grande(lista.value[(j + total) % total])
})
watch(() => props.imagens, fechar)

onKeyStroke('Escape', () => { if (atual.value) fechar() })
onKeyStroke('ArrowRight', () => ir(1))
onKeyStroke('ArrowLeft', () => ir(-1))
onBeforeUnmount(() => { if (aberta.value !== null) document.body.style.overflow = '' })

// celular: arrastar para o lado troca de imagem
let inicioX = null
const tocar = (e) => { inicioX = e.touches[0]?.clientX ?? null }
function soltar(e) {
  if (inicioX === null) return
  const dx = (e.changedTouches[0]?.clientX ?? inicioX) - inicioX
  inicioX = null
  if (Math.abs(dx) > 48) ir(dx < 0 ? 1 : -1)
}
</script>

<template>
  <section v-if="lista.length >= MINIMO" class="galeria-imagens">
    <h2 class="titulo-secao">Imagens</h2>
    <TrilhoComSetas largura="240px" largura-movel="200px" espaco="16px" rotulo="Imagens">
      <button
        v-for="(c, i) in lista"
        :key="c"
        class="miniatura"
        type="button"
        :aria-label="`Ver imagem ${i + 1} de ${lista.length}${titulo ? ` — ${titulo}` : ''}`"
        @click="abrir(i)"
      >
        <img :src="miniatura(c)" alt="" loading="lazy" />
      </button>
    </TrilhoComSetas>

    <Teleport to="body">
      <div
        v-if="atual"
        class="visor"
        role="dialog"
        aria-modal="true"
        :aria-label="`Imagens — ${titulo}`"
        @click.self="fechar"
        @touchstart.passive="tocar"
        @touchend="soltar"
      >
        <div class="visor-barra d-flex align-center justify-between gap-sx">
          <span class="visor-textos">
            <strong>{{ titulo }}</strong>
            <small>{{ aberta + 1 }} / {{ lista.length }}</small>
          </span>
          <button type="button" class="visor-botao d-grid grid-center radius-full" aria-label="Fechar imagens" title="Fechar" @click="fechar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12" /><path d="M18 6 6 18" /></svg>
          </button>
        </div>

        <div class="visor-palco" @click.self="fechar">
          <button type="button" class="visor-botao visor-seta anterior d-grid grid-center radius-full" aria-label="Imagem anterior" @click="ir(-1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
          </button>
          <img :key="atual" class="visor-imagem radius-default" :src="grande(atual)" :alt="`Imagem ${aberta + 1} de ${lista.length} — ${titulo}`" />
          <button type="button" class="visor-botao visor-seta proxima d-grid grid-center radius-full" aria-label="Próxima imagem" @click="ir(1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
          </button>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.galeria-imagens { margin-top: 32px; }
.titulo-secao { margin: 0 0 16px; font-family: var(--display); font-size: 18px; font-weight: 700; }
/* miniatura: mesmo cartão dos trailers */
.miniatura {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 8px;
  background: var(--ink-2);
  cursor: pointer;
}
.miniatura img { display: block; width: 100%; height: 100%; object-fit: cover; opacity: 0.9; transition: opacity 0.2s, transform 0.3s; }
.miniatura:hover, .miniatura:focus-visible { border-color: rgba(var(--gold-rgb), 0.6); outline: none; }
.miniatura:hover img { opacity: 1; transform: scale(1.03); }

/* visor: janela por cima da página */
.visor {
  position: fixed;
  inset: 0;
  z-index: 400;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 16px;
  padding: 16px;
  background: rgba(0, 0, 0, 0.94);
  animation: aparecer 0.2s ease-out;
}
.visor-barra { width: min(1200px, 100%); margin: 0 auto; }
.visor-textos { display: grid; min-width: 0; }
.visor-textos strong { overflow: hidden; color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.visor-textos small { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; }
.visor-palco {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 0;
}
.visor-imagem {
  display: block;
  max-width: min(1200px, 100%);
  max-height: 100%;
  object-fit: contain;
  background: #000;
  animation: aparecer 0.2s ease-out;
}
.visor-botao {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(244, 237, 224, 0.2);
  background: rgba(20, 16, 10, 0.8);
  color: var(--cream);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}
.visor-botao:hover { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.visor-botao svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.visor-seta { position: absolute; top: 50%; z-index: 1; transform: translateY(-50%); }
.visor-seta.anterior { left: 16px; }
.visor-seta.proxima { right: 16px; }
/* celular: setas menores, coladas na borda (arrastar é o principal) */
@media (max-width: 760px) {
  .visor { padding: 16px 8px; }
  .visor-seta { width: 32px; height: 32px; }
  .visor-seta.anterior { left: 8px; }
  .visor-seta.proxima { right: 8px; }
}
@keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .visor, .visor-imagem { animation: none; }
  .miniatura img { transition: none; }
}
</style>
