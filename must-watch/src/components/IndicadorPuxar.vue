<script setup>
/* Indicador do "puxar para atualizar": o logo desce com o dedo, gira e pulsa enquanto atualiza. */
defineProps({
  puxada: { type: Number, default: 0 },
  limite: { type: Number, default: 72 },
  atualizando: { type: Boolean, default: false },
})
</script>

<template>
  <div
    v-show="puxada > 0 || atualizando"
    class="indicador-puxar"
    :class="{ pronto: puxada >= limite, atualizando }"
    :style="{ transform: `translate(-50%, ${puxada}px) rotate(${puxada * 3}deg)`, opacity: Math.min(1, puxada / limite) }"
    role="status"
    :aria-label="atualizando ? 'Atualizando' : 'Solte para atualizar'"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v5h-5" /></svg>
  </div>
</template>

<style scoped>
.indicador-puxar {
  position: fixed; top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; z-index: 80;
  width: 40px; height: 40px; display: grid; place-items: center; border-radius: 50%;
  background: rgba(var(--ink-2-rgb), 0.95); border: 1px solid rgba(var(--cream-rgb), 0.16); color: var(--muted);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45); pointer-events: none;
}
.indicador-puxar svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.indicador-puxar.pronto { color: var(--gold); border-color: rgba(var(--gold-rgb), 0.5); }
.indicador-puxar.atualizando { transition: transform 0.2s ease; color: var(--gold); }
.indicador-puxar.atualizando svg { animation: girar 0.8s linear infinite; }
@keyframes girar { to { transform: rotate(360deg); } }
@media (hover: hover) { .indicador-puxar { display: none !important; } } /* só toque */
</style>
