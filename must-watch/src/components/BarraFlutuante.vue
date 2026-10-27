<script setup>
import IconeApp from '@/components/IconeApp.vue'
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
  // só no celular (≤560px): no computador a página tem o próprio voltar e o compartilhar nas ações
  // (o banner do título, DetalhesView) — a barra vazia sobre a cena ficava perdida
  soCelular: { type: Boolean, default: false },
  // celular, no topo da página: a logo do Must Watch no centro, entre o voltar e o compartilhar
  logo: { type: Boolean, default: false },
})

const emit = defineEmits(['voltar', 'compartilhar'])

/*
 * Celular: no topo da página a barra fica escondida (a cena de fundo aparece inteira);
 * ela entra depois de rolar um pouco (CSS em max-width 560px).
 */
const noTopo = ref(true)
// o nome na barra só depois de rolar além do título grande da página (antes ele aparecia duas vezes)
const comNome = ref(false)
let agendado = false
function medir() {
  agendado = false
  noTopo.value = window.scrollY < 140
  comNome.value = window.scrollY > 320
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
    :data-so-celular="props.soCelular || undefined"
    :style="{
      '--barra-top': props.top,
      '--barra-margem-top': props.margemTop,
      '--barra-raio': props.raio,
      '--barra-tamanho-titulo': props.tamanhoTitulo,
    }"
  >
  
    <button
      class="barra-btn barra-voltar grid-center radius-default"
      type="button"
      aria-label="Voltar"
      title="Voltar"
      @click="emit('voltar')"
    >
      <IconeApp nome="seta-esquerda" class="icon-sm" />
    </button>

    <RouterLink
      v-if="props.logo"
      to="/"
      class="barra-logo"
      aria-label="Must Watch, início"
      :tabindex="noTopo ? undefined : -1"
    >
      <img src="/must-watch-logo-branca.svg" alt="Must Watch" width="96" height="41" />
    </RouterLink>

    <div
      class="barra-titulo overflow-hidden txt-weight-bold"
      :class="{ 'sem-nome': !comNome }"
      :title="props.titulo || props.tituloFallback"
      :aria-hidden="!comNome"
    >
      {{ props.titulo || props.tituloFallback }}
    </div>

    <div class="barra-acoes d-flex align-center gap-sx">

      <slot name="acoes" />

      <button
        v-if="props.compartilharVisivel"
        class="barra-btn barra-compartilhar grid-center radius-default"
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
  width: min(var(--largura-topo), calc(100% - 24px));
  height: 58px;
  margin: var(--barra-margem-top) auto -72px;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  padding: 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  border-radius: var(--barra-raio);
  background: rgba(var(--ink-rgb), 0.62);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(var(--cream-rgb), 0.06);
}

.barra-flutuante[data-transicao-top='true'] {
  transition: top 220ms ease;
}

.barra-btn {
  width: 42px;
  height: 42px;
  border: 0;
  background: rgba(var(--cream-rgb), 0.05);
  color: var(--cream);
  cursor: pointer;
}

.barra-btn:hover {
  background: rgba(var(--cream-rgb), 0.1);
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

.barra-titulo.sem-nome { opacity: 0; }
.barra-titulo {
  transition: opacity 0.2s ease;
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
.barra-titulo, .barra-acoes > * { transition: opacity 0.2s ease; }
/* celular, no topo da página: só o voltar (canto superior esquerdo) e o compartilhar
   (canto direito), soltos sobre o banner; o fundo, o título e as outras ações entram ao rolar */
@media (max-width: 560px) {
  /* presa à tela desde o início (sticky ficava na posição do fluxo, ~100 px abaixo do topo,
     e o voltar aparecia no meio do banner); ela não ocupa espaço no fluxo de qualquer forma */
  .barra-flutuante {
    position: fixed !important;
    left: 8px;
    right: 8px;
    width: auto;
    margin: 0;
    top: calc(var(--nav-stack-offset) + env(safe-area-inset-top, 0px) + 8px);
  }
  .barra-flutuante[data-no-topo='true'] {
    background: transparent; border-color: transparent; box-shadow: none;
    backdrop-filter: none; -webkit-backdrop-filter: none; pointer-events: none;
  }
  .barra-flutuante[data-no-topo='true'] .barra-titulo,
  .barra-flutuante[data-no-topo='true'] .barra-acoes > :not(.barra-compartilhar) { opacity: 0; pointer-events: none; }
  .barra-flutuante[data-no-topo='true'] .barra-voltar,
  .barra-flutuante[data-no-topo='true'] .barra-compartilhar {
    pointer-events: auto;
    background: rgba(var(--veu-rgb), 0.56);
    backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  }
}
/* a logo: centralizada na tela, só no topo (ao rolar, o nome do título entra no lugar) */
.barra-logo { display: none; }
@media (max-width: 560px) {
  .barra-logo {
    position: absolute;
    top: 50%;
    left: 50%;
    display: block;
    width: 88px;
    line-height: 0;
    transform: translate(-50%, -50%);
    transition: opacity 0.2s ease;
  }
  .barra-logo img { display: block; width: 100%; height: auto; filter: drop-shadow(0 2px 12px rgba(0, 0, 0, 0.55)); }
  .barra-flutuante[data-no-topo='true'] .barra-logo { pointer-events: auto; }
  .barra-flutuante:not([data-no-topo='true']) .barra-logo { opacity: 0; pointer-events: none; }
}
@media (min-width: 561px) {
  .barra-flutuante[data-so-celular] { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .barra-flutuante, .barra-titulo { transition: none; }
}
</style>
