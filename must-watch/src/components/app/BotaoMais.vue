<script setup>
/*
 * Celular: o botão redondo flutuante do "Mais" (MenuMais), à direita e logo acima da barra de
 * baixo. Some junto com a barra ao rolar para baixo; fica dourado quando a tela aberta é uma do
 * menu (como a aba ativa da barra). No PC não aparece: lá é o "Ver mais" do topo.
 */
import IconeApp from '@/components/IconeApp.vue'

defineProps({
  oculto: { type: Boolean, default: false },
  aceso: { type: Boolean, default: false },
  aberto: { type: Boolean, default: false },
})
defineEmits(['abrir'])
</script>

<template>
  <button
    type="button"
    class="botao-mais position-fixed z-index-55 d-none"
    :class="{ oculto, aceso, aberto }"
    :aria-expanded="aberto"
    aria-haspopup="dialog"
    aria-label="Mais: outras páginas e ações"
    @click="$emit('abrir')"
  >
    <IconeApp nome="mais" />
  </button>
</template>

<style scoped>
/* redondo, à direita, logo acima da barra (que tem ~64px e fica a 8–10px do fim da tela) */
.botao-mais {
  right: 16px;
  bottom: calc(env(safe-area-inset-bottom) + 88px);
  place-items: center;
  width: 56px;
  height: 56px;
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  border-radius: 50%;
  background: rgba(var(--vidro-rgb), 0.88);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
  color: var(--cream);
  cursor: pointer;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease, background 0.15s, color 0.15s;
}
.botao-mais svg { width: 24px; height: 24px; transition: transform 0.2s; }
.botao-mais.aberto svg { transform: rotate(45deg); }
.botao-mais.aceso { background: var(--selecao); border-color: var(--selecao); color: var(--ink); }
.botao-mais:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.botao-mais.oculto { transform: translateY(calc(100% + 96px)); opacity: 0; pointer-events: none; }
@media (max-width: 760px) { .botao-mais { display: grid; } }
@media (max-width: 430px) { .botao-mais { bottom: calc(env(safe-area-inset-bottom) + 80px); } }
@media (prefers-reduced-motion: reduce) { .botao-mais, .botao-mais svg { transition: opacity 0.2s; } }
</style>
