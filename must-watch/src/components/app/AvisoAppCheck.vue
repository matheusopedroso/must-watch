<script setup>
/*
 * Faixa quando o App Check não consegue o token (services/firebase/base.js → evento
 * `mw:app-check`). No `npm run dev` lembra de cadastrar o token de depuração; em produção só
 * aparece com o App Check obrigatório (VITE_APPCHECK_OBRIGATORIO=true), dizendo o que fazer
 * em vez de deixar as telas vazias. Fecha no "×" até a próxima abertura.
 * Regras e textos: utils/appCheck.js.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { TEXTOS_APP_CHECK, deveAvisarAppCheck } from '@/utils/appCheck'

const motivo = ref(typeof window !== 'undefined' ? window.__mwAppCheckFalha || null : null)
const fechado = ref(false)
const aoFalhar = (e) => { motivo.value = e.detail }

onMounted(() => window.addEventListener('mw:app-check', aoFalhar))
onBeforeUnmount(() => window.removeEventListener('mw:app-check', aoFalhar))

const visivel = computed(() => !fechado.value && deveAvisarAppCheck(motivo.value, {
  dev: import.meta.env.DEV,
  obrigatorio: import.meta.env.VITE_APPCHECK_OBRIGATORIO === 'true',
}))
</script>

<template>
  <Transition name="faixa">
    <div v-if="visivel" class="aviso-app-check d-flex align-center gap-sx p-sx radius-default" role="alert">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" /><path d="M12 9v4M12 16h.01" /></svg>
      <span class="texto">{{ TEXTOS_APP_CHECK[motivo] }}</span>
      <button class="fechar" type="button" aria-label="Fechar aviso" @click="fechado = true">×</button>
    </div>
  </Transition>
</template>

<style scoped>
/* no topo, como a faixa de conexão (AvisoConexao.vue), mas com espaço para duas linhas */
.aviso-app-check {
  position: fixed; top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; z-index: 950; transform: translateX(-50%);
  width: min(640px, calc(100vw - 32px));
  background: rgba(var(--ink-2-rgb), 0.96); border: 1px solid rgba(var(--erro-rgb), 0.45); color: #f0c2b7;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
  font-family: var(--ui); font-size: 12px; font-weight: 700; line-height: 1.5;
}
.aviso-app-check svg { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.texto { flex: 1; min-width: 0; }
.fechar { flex: 0 0 32px; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; font-size: 20px; cursor: pointer; }
.faixa-enter-active, .faixa-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.faixa-enter-from, .faixa-leave-to { opacity: 0; transform: translate(-50%, -10px); }
@media (prefers-reduced-motion: reduce) { .faixa-enter-active, .faixa-leave-active { transition: opacity 0.2s; } }
</style>
