<script setup>
/*
 * O "D" do admin: o título já tem dublagem cadastrada no app. Mesmo círculo das ações do cartão
 * (botao-redondo), mas só marca: o toque passa para o cartão. Quem decide se aparece é o
 * cartão/linha, com useMarcaDublagemAdmin (composables/useObrasDubladas.js).
 */
</script>

<template>
  <span class="botao-redondo marca-dublagem" role="img" aria-label="Dublagem cadastrada" title="Dublagem cadastrada (só o admin vê)">D</span>
</template>

<style scoped>
.marca-dublagem {
  pointer-events: none;
  color: var(--gold);
  box-shadow: inset 0 0 0 1px rgba(var(--gold-rgb), 0.55);
  font-family: var(--ui);
  font-size: 0.8125rem;
  font-weight: 800;
  line-height: 1;
}
</style>
