<script setup>
/*
 * Quem chega pelo link a uma página aberta (a página de um dublador ou ator, uma lista pública)
 * sem acesso ao beta: no lugar do menu, um convite fixo no pé da tela — pedir convite (lista de
 * espera, com o ?ref= do link guardado como origem) ou entrar com o código, voltando para esta página.
 * Quem mostra: App.vue (rotas com meta.publica + meta.menuComConta, sem acesso), só no celular:
 * no computador, o lugar é do topo de visitante (TopoVisitante.vue).
 * No celular é uma barra de uma linha só (o logo e os dois botões): o cartão com o texto cobria
 * quase um quarto da tela, bem em cima do conteúdo que a pessoa veio ver.
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'

const route = useRoute()
const volta = computed(() => route.fullPath)
</script>

<template>
  <!-- reserva a altura do convite: o fim da página não fica escondido atrás dele -->
  <div class="reserva" aria-hidden="true"></div>
  <aside class="convite-visitante d-flex flex-wrap flex-center gap-default p-default radius-md" aria-label="Must Watch em beta fechado">
    <div class="texto d-grid gap-sx">
      <!-- a saída para o resto do app: no celular, a página aberta não tem outro menu -->
      <RouterLink to="/" class="inicio d-flex align-center gap-sx" aria-label="Must Watch: conhecer o app">
        <img src="/must-watch-logo.svg" alt="" class="logo" width="56" height="24" />
        <span class="conhecer d-flex align-center">Conhecer o app <IconeApp nome="seta-direita" /></span>
      </RouterLink>
      <p class="m-0">Filmes e séries com a dublagem brasileira no centro. Estamos em beta fechado.</p>
    </div>
    <div class="d-flex flex-wrap flex-center gap-sx">
      <RouterLink class="btn-principal" :to="{ name: 'entrar', query: { lista: '1', volta } }">Pedir convite</RouterLink>
      <RouterLink class="btn-secundario" :to="{ name: 'entrar', query: { volta } }">
        <span class="rotulo-longo">Já tenho convite</span><span class="rotulo-curto">Entrar</span>
      </RouterLink>
    </div>
  </aside>
</template>

<style scoped>
.reserva { height: 160px; }
.convite-visitante {
  position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); z-index: 60; transform: translateX(-50%);
  width: min(720px, calc(100% - 32px));
  background: rgba(var(--ink-rgb), 0.92); border: 1px solid rgba(var(--gold-rgb), 0.32); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(12px);
}
.texto { flex: 1 1 280px; font-family: var(--ui); font-size: 0.8125rem; line-height: 1.4; color: rgba(var(--cream-rgb), 0.86); }
.inicio { color: var(--gold); font-size: 0.75rem; font-weight: 700; text-decoration: none; }
.logo { display: block; height: 24px; width: auto; }
.conhecer :deep(svg) { width: 16px; height: 16px; }
.rotulo-curto { display: none; }
/* celular: uma linha só — o logo (a saída para o app) à esquerda, os botões à direita */
@media (max-width: 560px) {
  .reserva { height: 96px; }
  .convite-visitante { flex-wrap: nowrap; justify-content: space-between; padding: 8px 8px 8px 16px; }
  .texto { flex: 0 1 auto; }
  .texto p, .conhecer { display: none; }
  .convite-visitante > .d-flex { flex-wrap: nowrap; }
  .convite-visitante :is(.btn-principal, .btn-secundario) { padding-inline: 16px; }
  .rotulo-longo { display: none; }
  .rotulo-curto { display: inline; }
}
</style>
