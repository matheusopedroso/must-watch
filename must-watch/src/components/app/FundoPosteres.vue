<script setup>
/*
 * O fundo de pôsteres do app: as colunas rolando (MosaicoPosteres), o véu (escuro só no centro,
 * para o texto ler bem; nas bordas os pôsteres aparecem com cor) e as luzes coloridas derivando.
 *   <FundoPosteres :posteres="…" />               a tela toda, parado no lugar (tela de entrar)
 *   <FundoPosteres :posteres="…" :fixo="false" /> dentro de um bloco (topo da vitrine), que
 *                                                 se dissolve no fundo da página embaixo
 */
import MosaicoPosteres from '@/components/app/MosaicoPosteres.vue'

defineProps({
  posteres: { type: Array, default: () => [] },
  fixo: { type: Boolean, default: true },
})
</script>

<template>
  <div class="fundo-posteres" :class="{ contido: !fixo }" aria-hidden="true">
    <MosaicoPosteres :posteres="posteres" :fixo="fixo" />
    <div class="veu"></div>
    <div class="aurora"></div>
  </div>
</template>

<style scoped>
.fundo-posteres { position: fixed; inset: 0; z-index: 0; pointer-events: none; }
.fundo-posteres.contido { position: absolute; overflow: hidden; }
/* véu: escuro só no centro (leitura); nas bordas os pôsteres aparecem com cor */
.veu {
  position: absolute; inset: 0; z-index: 1;
  background:
    radial-gradient(ellipse 50% 60% at center, rgba(20, 16, 10, 0.7) 0%, rgba(20, 16, 10, 0.4) 70%, rgba(20, 16, 10, 0.5) 100%),
    linear-gradient(180deg, rgba(20, 16, 10, 0.2), rgba(20, 16, 10, 0.45));
}
/* dentro de um bloco: some aos poucos no fundo da página (o fade do banner para o conteúdo) */
.contido .veu {
  background:
    radial-gradient(ellipse 46% 52% at 50% 46%, rgba(20, 16, 10, 0.72) 0%, rgba(20, 16, 10, 0.3) 72%, rgba(20, 16, 10, 0.2) 100%),
    linear-gradient(180deg, rgba(20, 16, 10, 0.35) 0%, rgba(20, 16, 10, 0) 16%, rgba(20, 16, 10, 0) 45%, rgba(20, 16, 10, 0.75) 78%, var(--ink) 96%);
}
/* luzes coloridas (destaque, coral e verde-água) que derivam devagar por cima dos pôsteres */
.aurora {
  position: absolute; inset: -20%; z-index: 1; mix-blend-mode: screen;
  background:
    radial-gradient(circle at 22% 28%, rgba(var(--gold-rgb), 0.3), transparent 32%),
    radial-gradient(circle at 78% 74%, rgba(226, 104, 82, 0.26), transparent 34%),
    radial-gradient(circle at 82% 18%, rgba(111, 168, 160, 0.2), transparent 30%),
    radial-gradient(circle at 16% 86%, rgba(150, 96, 196, 0.16), transparent 30%);
  animation: aurora-deriva 24s ease-in-out infinite alternate;
}
/* no bloco, as luzes também somem embaixo, junto com os pôsteres */
.contido .aurora { -webkit-mask-image: linear-gradient(180deg, #000 45%, transparent 85%); mask-image: linear-gradient(180deg, #000 45%, transparent 85%); }
@keyframes aurora-deriva {
  from { transform: translate3d(-3%, -2%, 0) rotate(0deg); }
  to { transform: translate3d(3%, 2%, 0) rotate(6deg); }
}
@media (prefers-reduced-motion: reduce) { .aurora { animation: none; } }
</style>
