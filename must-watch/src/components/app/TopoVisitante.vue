<script setup>
/*
 * O topo de quem não está no beta: logo, as páginas abertas e o convite. É o mesmo da vitrine
 * (a "/" do visitante) e das páginas abertas por link no computador (título, temporada, pessoa,
 * estúdio, lista pública…) — App.vue mostra; no celular essas páginas seguem com o convite no pé
 * (ConviteVisitante), porque o topo delas é do banner.
 *
 * Fixo por cima do topo da página; ganha fundo ao rolar. `conviteAoRolar` (vitrine): o
 * "Pedir convite" só entra depois do primeiro bloco, que já tem o botão grande.
 */
import { computed } from 'vue'
import { useWindowScroll } from '@vueuse/core'
import { RouterLink, useRoute } from 'vue-router'
import { PAGINAS_ABERTAS } from '@/utils/vitrine'

const props = defineProps({
  conviteAoRolar: { type: Boolean, default: false },
})

const route = useRoute()
const { y } = useWindowScroll()
const rolou = computed(() => y.value > 24)
const mostraConvite = computed(() => !props.conviteAoRolar || y.value > 520)
// fora da "/", entrar ou pedir convite volta para a página em que a pessoa estava
const volta = computed(() => (route.name === 'home' ? undefined : route.fullPath))
/* "Sobre" fica no rodapé: aqui só o que dá para explorar */
const paginas = PAGINAS_ABERTAS.filter((p) => p.para !== '/sobre')
</script>

<template>
  <header class="topo-visitante" :class="{ rolou }">
    <div class="interno d-flex align-center justify-between gap-default">
      <RouterLink to="/" aria-label="Must Watch, início"><img src="/must-watch-logo.svg" alt="Must Watch" class="logo" width="74" height="32" /></RouterLink>
      <nav class="paginas d-flex align-center gap-sx" aria-label="Explore sem conta">
        <RouterLink v-for="p in paginas" :key="p.para" :to="p.para" class="pagina radius-pilula p-bl-sx p-i-default">{{ p.rotulo }}</RouterLink>
      </nav>
      <div class="d-flex align-center gap-sx">
        <Transition name="aparece">
          <RouterLink v-if="mostraConvite" class="btn primary radius-md small" :to="{ name: 'entrar', query: { lista: '1', volta } }">Pedir convite</RouterLink>
        </Transition>
        <RouterLink class="btn contorno radius-md small" :to="{ name: 'entrar', query: { volta } }">Entrar</RouterLink>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topo-visitante {
  position: fixed; top: 0; left: 0; right: 0; z-index: 50; padding-block: 16px;
  transition: background 0.3s ease, padding 0.3s ease, box-shadow 0.3s ease, backdrop-filter 0.3s;
}
.topo-visitante.rolou {
  padding-block: 8px; background: rgba(20, 16, 10, 0.78); box-shadow: 0 1px 0 rgba(244, 237, 224, 0.08);
  backdrop-filter: blur(14px) saturate(1.2); -webkit-backdrop-filter: blur(14px) saturate(1.2);
}
/* a largura do conteúdo da página (a vitrine passa a dela em --largura-topo) */
.interno { width: min(var(--largura-topo, var(--largura-conteudo)), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto; }
.logo { display: block; height: 32px; width: auto; }
.pagina { color: rgba(246, 239, 221, 0.78); font-family: var(--ui); font-size: 13px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: color 0.15s, background 0.15s; }
.pagina:hover { color: var(--cream); background: rgba(244, 237, 224, 0.08); }
.pagina.router-link-active { color: var(--gold); }
.aparece-enter-active, .aparece-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.aparece-enter-from, .aparece-leave-to { opacity: 0; transform: translateY(-8px); }
@media (max-width: 960px) { .paginas { display: none; } }
</style>
