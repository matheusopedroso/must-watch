<script setup>
/*
 * "Lista" na linha de ações do banner do título (views/DetalhesView.vue): o BotaoLista no mesmo
 * formato das AcaoIcone (círculo claro translúcido; na lista, verde-água) com o rótulo embaixo.
 * No computador fica só o ícone, como as outras ações (o rótulo continua para o leitor de tela).
 *   <AcaoLista :midia="midia" :ativa="naLista" />
 */
import BotaoLista from '@/components/BotaoLista.vue'

defineProps({
  midia: { type: Object, required: true },
  ativa: { type: Boolean, default: false }, // já está numa lista
})
</script>

<template>
  <div class="acao-lista" :class="{ ativa }">
    <BotaoLista :midia="midia" grande incluir-quero-ver />
    <span>Lista</span>
  </div>
</template>

<style scoped>
.acao-lista {
  display: grid; justify-items: center; gap: 8px; width: 76px;
  color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 600; text-align: center;
}
.acao-lista :deep(.botao-redondo) {
  width: 40px; height: 40px; border: 0; box-shadow: none; backdrop-filter: none;
  background: rgba(var(--cream-rgb), 0.1); color: var(--cream);
}
.acao-lista :deep(.botao-redondo:hover) { background: rgba(var(--cream-rgb), 0.18); }
.acao-lista :deep(.botao-redondo.on) { background: var(--teal); color: var(--sobre-teal); }
.acao-lista.ativa { color: var(--teal); } /* rótulo verde-água, como nas outras ações ligadas */
.acao-lista :deep(.botao-redondo svg) { width: 20px; height: 20px; }
/* computador: só o ícone, como as outras ações (o resto vem do _hero-banner.scss) */
@media (min-width: 561px) {
  .acao-lista { width: auto; }
  .acao-lista > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .acao-lista :deep(.botao-redondo) { width: 44px; height: 44px; }
}
</style>
