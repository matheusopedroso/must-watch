<script setup>
/*
 * Selo fixo enquanto o modo de teste está ligado (os dados podem estar desatualizados
 * de propósito). Leva ao painel do admin, onde ele é desligado.
 */
import { RouterLink } from 'vue-router'
import { modoTesteAtivo } from '@/services/modoTeste'

const ativo = modoTesteAtivo()
</script>

<template>
  <RouterLink
    v-if="ativo"
    :to="{ name: 'admin' }"
    class="selo-teste d-inline-flex align-center gap-sx p-i-sx radius-default"
    title="Modo de teste ligado: leituras do Firebase e respostas do TMDB vêm da cópia do aparelho"
  >
    <span class="ponto radius-full" aria-hidden="true" />
    Modo teste
  </RouterLink>
</template>

<style scoped>
.selo-teste {
  position: fixed; top: calc(env(safe-area-inset-top) + 8px); left: 50%; z-index: 950; transform: translateX(-50%);
  height: 24px; border: 1px solid rgba(var(--gold-rgb), 0.5); background: rgba(var(--ink-rgb), 0.88);
  color: var(--gold); font-family: var(--ui); font-size: 0.6875rem; font-weight: 800; letter-spacing: 0.12em;
  text-decoration: none; text-transform: uppercase; backdrop-filter: blur(8px);
}
.ponto { width: 8px; height: 8px; background: var(--gold); animation: piscar 1.6s ease-in-out infinite; }
@keyframes piscar { 50% { opacity: 0.3; } }
@media (prefers-reduced-motion: reduce) { .ponto { animation: none; } }
</style>
