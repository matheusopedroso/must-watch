<script setup>
/*
 * Quem chega pelo link a uma página aberta (a página de um dublador ou ator, uma lista pública)
 * sem acesso ao beta: no lugar do menu, um convite fixo no pé da tela — pedir convite (lista de
 * espera, com o ?ref= do link guardado como origem) ou entrar com o código, voltando para esta página.
 * Quem mostra: App.vue (rotas com meta.publica + meta.menuComConta, sem acesso), só no celular:
 * no computador, o lugar é do topo de visitante (TopoVisitante.vue).
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const volta = computed(() => route.fullPath)
</script>

<template>
  <!-- reserva a altura do convite: o fim da página não fica escondido atrás dele -->
  <div class="reserva" aria-hidden="true"></div>
  <aside class="convite-visitante d-flex flex-wrap flex-center gap-default p-default radius-md" aria-label="Must Watch em beta fechado">
    <p class="texto">
      <strong>Must Watch</strong> · filmes e séries com a dublagem brasileira no centro. Estamos em beta fechado.
    </p>
    <div class="d-flex flex-wrap flex-center gap-sx">
      <RouterLink class="btn primary radius-md medium" :to="{ name: 'entrar', query: { lista: '1', volta } }">Pedir convite</RouterLink>
      <RouterLink class="btn contorno medium" :to="{ name: 'entrar', query: { volta } }">Já tenho convite</RouterLink>
    </div>
  </aside>
</template>

<style scoped>
.reserva { height: 160px; }
.convite-visitante {
  position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); z-index: 60; transform: translateX(-50%);
  width: min(720px, calc(100% - 32px));
  background: rgba(20, 16, 10, 0.92); border: 1px solid rgba(var(--gold-rgb), 0.32); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(12px);
}
.texto { flex: 1 1 280px; margin: 0; font-family: var(--ui); font-size: 13px; line-height: 1.4; color: rgba(246, 239, 221, 0.86); }
@media (max-width: 560px) {
  .reserva { height: 200px; }
  .texto { text-align: center; }
}
</style>
