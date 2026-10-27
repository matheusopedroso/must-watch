<script setup>
/*
 * O "Ordenar  Atividade: mais recentes ⌄" do canto direito das telas com grade (a lista aberta,
 * Perfil → Filmes / Séries). Só o botão: quem usa abre a folha de ordens (ModalAcoes) no clique.
 */
import IconeApp from '@/components/IconeApp.vue'

defineProps({
  atual: { type: String, required: true }, // o rótulo da ordem aplicada
  ativo: { type: Boolean, default: false }, // fora da ordem padrão: destaca
})
defineEmits(['click'])
</script>

<template>
  <button type="button" class="ordenar d-inline-flex align-center gap-sx radius-pilula" :class="{ ativo }" @click="$emit('click')">
    <span class="rotulo">Ordenar</span>
    <strong class="atual">{{ atual }}</strong>
    <IconeApp nome="seta-baixo" />
  </button>
</template>

<style scoped>
.ordenar {
  flex: 0 0 auto;
  padding: 8px 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.18s;
}
.ordenar:hover { border-color: rgba(var(--cream-rgb), 0.28); }
.ordenar.ativo { border-color: rgba(var(--gold-rgb), 0.5); }
.rotulo { color: var(--muted); }
.atual { font-weight: 700; }
.ordenar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
