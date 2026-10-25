<script setup>
/*
 * A barra acima das grades (a lista aberta, Perfil → Filmes / Séries): os filtros à esquerda (rolam de
 * lado se não couberem) e o "Ordenar" à direita, na largura do conteúdo.
 *
 *   <BarraFiltros>
 *     <FiltroStatus … />          ← esquerda
 *     <template #direita><BotaoOrdenar … /></template>
 *   </BarraFiltros>
 */
</script>

<template>
  <div class="barra-filtros d-flex align-center justify-between gap-default">
    <div class="filtros d-flex align-center gap-sx">
      <slot />
    </div>
    <div v-if="$slots.direita" class="direita d-flex align-center gap-sx">
      <slot name="direita" />
    </div>
  </div>
</template>

<style scoped>
.barra-filtros {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 24px;
}
.filtros {
  /* ocupa o que sobra: assim uma busca dentro dela pode ter largura própria (min(400px, 100%)) */
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.filtros::-webkit-scrollbar { display: none; }
.direita { flex: 0 0 auto; }
/* celular: os filtros numa linha que rola, o Ordenar embaixo, à direita */
@media (max-width: 760px) {
  .barra-filtros { flex-direction: column; align-items: stretch; gap: 8px; }
  .direita { justify-content: flex-end; }
}
</style>
