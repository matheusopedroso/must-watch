<script setup>
// Botão "⋮" que abre a folha de ações (ModalAcoes). @click e title passam direto.
// Com `ocupado`, gira no lugar dos pontinhos e não abre.
defineProps({
  rotulo: { type: String, default: 'Mais ações' },
  ocupado: { type: Boolean, default: false },
  compacto: { type: Boolean, default: false }, // menor, para ficar ao lado de um título
})
</script>

<template>
  <button
    class="mais-acoes"
    :class="{ compacto }"
    type="button"
    :disabled="ocupado"
    :title="rotulo"
    :aria-label="rotulo"
    aria-haspopup="dialog"
  >
    <span v-if="ocupado" class="giro" aria-hidden="true"></span>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
  </button>
</template>

<style scoped>
.mais-acoes {
  display: inline-grid;
  place-items: center;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 50%;
  background: rgba(244, 237, 224, 0.03);
  color: var(--muted);
  vertical-align: middle;
  cursor: pointer;
}
.mais-acoes:hover:not(:disabled) {
  border-color: rgba(var(--gold-rgb), 0.5);
  color: var(--gold);
}
.mais-acoes:disabled {
  cursor: default;
}
svg {
  width: 16px;
  height: 16px;
  fill: currentColor;
}
.compacto {
  width: 28px;
  height: 28px;
}
.compacto svg {
  width: 14px;
  height: 14px;
}
</style>
