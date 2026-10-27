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
/* dentro de um bloco (topo da vitrine): pôsteres, véu e luzes se dissolvem juntos no fundo da
   página — a mesma transição dos banners (assets/components/_hero-banner.scss). A máscara vai até
   o transparente, então não sobra degrau entre o bloco e o que vem embaixo, seja qual for a cor */
.fundo-posteres.contido {
  position: absolute;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
}
/* véu: escuro só no centro (leitura); nas bordas os pôsteres aparecem com cor */
.veu {
  position: absolute; inset: 0; z-index: 1;
  background:
    radial-gradient(ellipse 50% 60% at center, rgba(var(--ink-rgb), 0.7) 0%, rgba(var(--ink-rgb), 0.4) 70%, rgba(var(--ink-rgb), 0.5) 100%),
    linear-gradient(180deg, rgba(var(--ink-rgb), 0.2), rgba(var(--ink-rgb), 0.45));
}
/* dentro de um bloco: escurece o centro (leitura) e vai pesando embaixo; quem some é a máscara */
.contido .veu {
  background:
    radial-gradient(ellipse 46% 52% at 50% 46%, rgba(var(--ink-rgb), 0.72) 0%, rgba(var(--ink-rgb), 0.3) 72%, rgba(var(--ink-rgb), 0.2) 100%),
    linear-gradient(180deg, rgba(var(--ink-rgb), 0.35) 0%, rgba(var(--ink-rgb), 0) 16%, rgba(var(--ink-rgb), 0) 45%, rgba(var(--ink-rgb), 0.6) 100%);
}
/* luzes coloridas (destaque, coral e verde-água) que derivam devagar por cima dos pôsteres */
.aurora {
  position: absolute; inset: -20%; z-index: 1; mix-blend-mode: screen;
  background:
    radial-gradient(circle at 22% 28%, rgba(var(--gold-rgb), 0.3), transparent 32%),
    radial-gradient(circle at 78% 74%, rgba(226, 104, 82, 0.26), transparent 34%),
    radial-gradient(circle at 82% 18%, rgba(var(--teal-rgb), 0.2), transparent 30%),
    radial-gradient(circle at 16% 86%, rgba(150, 96, 196, 0.16), transparent 30%);
  animation: aurora-deriva 24s ease-in-out infinite alternate;
}
@keyframes aurora-deriva {
  from { transform: translate3d(-3%, -2%, 0) rotate(0deg); }
  to { transform: translate3d(3%, 2%, 0) rotate(6deg); }
}
@media (prefers-reduced-motion: reduce) { .aurora { animation: none; } }
</style>
