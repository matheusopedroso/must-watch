<script setup>
/*
 * "Como foi?" — as reações ao episódio (utils/reacoes.js): quatro botões, tocar de novo tira.
 * Só desenha e avisa a escolha; quem grava é a tela (stores/historico.js → reagirEpisodio).
 * Usada na página do episódio e, logo depois de marcar, na lista da temporada (compacta).
 */
import { REACOES } from '@/utils/reacoes'

defineProps({
  valor: { type: String, default: null }, // a reação atual
  compacta: { type: Boolean, default: false }, // na lista: sem o "Como foi?" grande
})
const emit = defineEmits(['escolher'])
</script>

<template>
  <div class="reacoes d-flex align-center flex-wrap gap-sx" :class="{ compacta }" role="group" aria-label="Como foi o episódio?">
    <span class="pergunta txt-color-muted">Como foi?</span>
    <button
      v-for="r in REACOES"
      :key="r.id"
      class="reacao d-inline-flex align-center gap-sx radius-default"
      :class="{ ativa: valor === r.id }"
      type="button"
      :aria-pressed="valor === r.id"
      :title="valor === r.id ? `${r.rotulo} (tocar de novo tira)` : r.rotulo"
      @click.stop="emit('escolher', r.id)"
    >
      <span class="emoji" aria-hidden="true">{{ r.emoji }}</span>
      <span class="rotulo">{{ r.rotulo }}</span>
    </button>
  </div>
</template>

<style scoped>
.pergunta { font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
.reacao {
  min-height: 40px; padding: 0 16px; border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font: inherit; font-size: 0.8125rem; cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}
.reacao:hover { border-color: rgba(var(--gold-rgb), 0.5); }
.reacao:active { transform: scale(0.94); }
.reacao.ativa { border-color: var(--selecao); background: rgba(var(--selecao-rgb), 0.14); }
.reacao.ativa .emoji { animation: pulo 0.3s ease-out; }
.emoji { font-size: 1.125rem; line-height: 1; }
.compacta .pergunta { width: 100%; }
.compacta .reacao { min-height: 32px; padding: 0 8px; font-size: 0.75rem; }
.compacta .emoji { font-size: 1rem; }
@media (max-width: 520px) {
  /* celular: os quatro lado a lado, o emoji em cima do nome */
  .reacoes:not(.compacta) { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .reacoes:not(.compacta) .pergunta { grid-column: 1 / -1; }
  .reacoes:not(.compacta) .reacao { flex-direction: column; justify-content: center; min-height: 64px; padding: 8px; font-size: 0.75rem; }
  .compacta .rotulo { display: none; }
}
@keyframes pulo { 50% { transform: scale(1.35); } }
@media (prefers-reduced-motion: reduce) { .reacao.ativa .emoji { animation: none; } .reacao { transition: none; } }
</style>
