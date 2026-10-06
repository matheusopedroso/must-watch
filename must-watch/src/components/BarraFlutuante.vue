<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  titulo: { type: String, default: '' },
  tituloFallback: { type: String, default: '' },
  compartilharDesabilitado: { type: Boolean, default: false },
  compartilharVisivel: { type: Boolean, default: true },
  top: { type: String, default: '16px' },
  margemTop: { type: String, default: '16px' },
  raio: { type: String, default: '16px' },
  tamanhoTitulo: { type: String, default: '12px' },
  transicaoTop: { type: Boolean, default: false },
})

const emit = defineEmits(['voltar', 'compartilhar'])

/*
 * Celular: no topo da página a barra fica escondida (a cena de fundo aparece inteira);
 * ela entra depois de rolar um pouco (CSS em max-width 560px).
 */
const noTopo = ref(true)
let agendado = false
function medir() {
  agendado = false
  noTopo.value = window.scrollY < 140
}
const aoRolar = () => {
  if (!agendado) { agendado = true; requestAnimationFrame(medir) }
}
onMounted(() => {
  medir()
  window.addEventListener('scroll', aoRolar, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', aoRolar))
</script>

<template>
  <header
    class="barra-flutuante position-sticky z-index-40 d-grid align-center gap-sx"
    :data-transicao-top="props.transicaoTop"
    :data-no-topo="noTopo"
    :style="{
      '--barra-top': props.top,
      '--barra-margem-top': props.margemTop,
      '--barra-raio': props.raio,
      '--barra-tamanho-titulo': props.tamanhoTitulo,
    }"
  >
  
    <button
      class="barra-btn grid-center radius-default"
      type="button"
      aria-label="Voltar"
      title="Voltar"
      @click="emit('voltar')"
    >
      <svg class="icon-sm" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m15 18-6-6 6-6" />
      </svg>
    </button>

    <div
      class="barra-titulo overflow-hidden txt-weight-bold"
      :title="props.titulo || props.tituloFallback"
    >
      {{ props.titulo || props.tituloFallback }}
    </div>

    <div class="barra-acoes d-flex align-center gap-sx">

      <slot name="acoes" />

      <button
        v-if="props.compartilharVisivel"
        class="barra-btn grid-center radius-default"
        type="button"
        aria-label="Compartilhar"
        title="Compartilhar"
        :disabled="props.compartilharDesabilitado"
        @click="emit('compartilhar')"
      >
        <svg class="icon-sm" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="2.5" />
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="19" r="2.5" />
          <path d="m8.2 10.8 7.6-4.2M8.2 13.2l7.6 4.2" />
        </svg>
      </button>
    </div>
  </header>
</template>

<style scoped>
.barra-flutuante {
  top: var(--barra-top);
  width: min(1180px, calc(100% - 24px));
  height: 58px;
  margin: var(--barra-margem-top) auto -72px;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: var(--barra-raio);
  background: rgba(20, 16, 10, 0.62);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(244, 237, 224, 0.06);
}

.barra-flutuante[data-transicao-top='true'] {
  transition: top 220ms ease;
}

.barra-btn {
  width: 42px;
  height: 42px;
  border: 0;
  background: rgba(244, 237, 224, 0.05);
  color: var(--cream);
  cursor: pointer;
}

.barra-btn:hover {
  background: rgba(244, 237, 224, 0.1);
}

.barra-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.barra-btn svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.barra-titulo {
  min-width: 0;
  text-align: left;
  font-size: var(--barra-tamanho-titulo);
  letter-spacing: 0.05em;
  white-space: nowrap;
  text-overflow: ellipsis;
}



@media (max-width: 760px) {
  .barra-flutuante {
    margin-bottom: -72px;
  }
}

@media (max-width: 500px) {
  .barra-flutuante {
    /* logo abaixo do menu quando ele aparece; sobe para o topo quando o menu some ao rolar */
    top: calc(var(--nav-stack-offset) + 8px);
    transition: top 220ms ease, background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
    width: calc(100% - 16px);
    height: 54px;
  }

  .barra-btn {
    width: 38px;
    height: 38px;
  }
}

/* celular, no topo da página: a barra fica escondida e aparece ao rolar */
.barra-flutuante { transition: opacity 0.25s ease, transform 0.25s ease, background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease; }
.barra-titulo { transition: opacity 0.2s ease; }
@media (max-width: 560px) {
  .barra-flutuante[data-no-topo='true'] {
    opacity: 0; pointer-events: none; transform: translateY(-120%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .barra-flutuante, .barra-titulo { transition: none; }
}
</style>
