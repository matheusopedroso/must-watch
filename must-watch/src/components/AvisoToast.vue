<script setup>
/*
 * Aviso (toast): ícone opcional, texto e "Desfazer" quando a ação permite (ver ui.avisar).
 * Leitor de tela: o texto vai para uma região "status" que fica sempre na página (uma região que
 * nasce junto com o texto não é anunciada em vários leitores). Mouse em cima ou foco: não some.
 */
import { useUiStore } from '@/stores/ui'
const ui = useUiStore()

const ICONES = {
  ok: ['m5 12.5 4.5 4.5L19 7.5'],
  remover: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
  estrela: ['m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9Z'],
  aviso: ['M12 8v5', 'M12 16.5v.5', 'M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z'],
}
</script>

<template>
  <Teleport to="body">
    <div class="so-leitor" role="status" aria-live="polite" aria-atomic="true">{{ ui.avisoVisivel ? ui.aviso : '' }}</div>
    <Transition name="aviso">
      <div
        v-if="ui.avisoVisivel"
        class="aviso"
        :class="{ 'com-acao': ui.avisoDesfazer }"
        @mouseenter="ui.segurarAviso()"
        @mouseleave="ui.soltarAviso()"
        @focusin="ui.segurarAviso()"
        @focusout="ui.soltarAviso()"
      >
        <svg v-if="ICONES[ui.avisoIcone]" class="aviso-icone traco" viewBox="0 0 24 24" aria-hidden="true">
          <path v-for="d in ICONES[ui.avisoIcone]" :key="d" :d="d" />
        </svg>
        <span aria-hidden="true">{{ ui.aviso }}</span>
        <button v-if="ui.avisoDesfazer" class="aviso-desfazer" type="button" @click="ui.desfazerAviso()">Desfazer</button>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.aviso {
  position: fixed;
  left: 50%;
  bottom: calc(96px + env(safe-area-inset-bottom));
  z-index: 400;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100vw - 40px);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  text-align: center;
  background: var(--degrade-destaque);
  color: var(--sobre-destaque);
  font-size: 0.75rem;
  font-weight: 700;
  padding: 16px 16px;
  border-radius: 999px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  pointer-events: none;
}
.aviso.com-acao { pointer-events: auto; padding-right: 8px; }
.aviso-icone {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  stroke-width: 2.4;
}
.aviso-desfazer {
  margin-left: 4px; padding: 8px 16px; border: 0; border-radius: 999px; cursor: pointer;
  background: color-mix(in srgb, var(--sobre-destaque) 85%, transparent); color: var(--gold);
  font-family: var(--ui); font-size: 0.75rem; font-weight: 800;
}
.aviso-enter-active,
.aviso-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(12px);
}
@media (prefers-reduced-motion: reduce) {
  .aviso-enter-active, .aviso-leave-active { transition: opacity 0.2s; }
}
/* celular: acima do botão "Mais" (MenuMais, 56px sobre a barra), para não cobri-lo */
@media (max-width: 760px) { .aviso { bottom: calc(160px + env(safe-area-inset-bottom)); } }
</style>
