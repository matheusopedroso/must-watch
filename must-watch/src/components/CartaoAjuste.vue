<script setup>
/*
 * Cartão da tela de Ajustes, no padrão do painel do admin: ícone, título com selo de status,
 * descrição e, à direita, UMA ação compacta (slot "acao": botão pequeno, chave liga/desliga ou link).
 * No celular a ação desce para baixo do texto. O slot padrão (corpo) é para o que vem depois:
 * perfil, última sincronização, logos, avisos.
 * Hierarquia dos botões na tela: dourado (btn primary small) só para a ação principal da página
 * (entrar com Google); o resto com .aj-botao (contorno, como no admin); preferências com a chave
 * liga/desliga (Interruptor); sair/desconectar como link (.aj-link).
 * Peças prontas para o corpo: .aj-acoes, .aj-info, .aj-nota, .aj-erro, .aj-link (+ .aj-link-perigo).
 */
import { Comment, Fragment, Text, useSlots } from 'vue'

defineProps({
  titulo: { type: String, required: true },
  descricao: { type: String, default: '' },
  selo: { type: String, default: '' }, // texto do selo; vazio esconde
  ligado: { type: Boolean, default: false }, // selo verde
  iconeLivre: { type: Boolean, default: false }, // sem o fundo dourado (logo que já tem cor)
})

/* O corpo só aparece se o slot renderizar algo de verdade: um <template> com v-if falso ainda
   "existe" ($slots.default), mas só devolve comentários — e o .corpo vazio somava a margem. */
const slots = useSlots()
function temConteudo(nos) {
  return nos.some((no) => {
    if (no.type === Comment) return false
    if (no.type === Fragment) return Array.isArray(no.children) && temConteudo(no.children)
    if (no.type === Text) return String(no.children).trim() !== ''
    return true
  })
}
</script>

<template>
  <section class="aj-card">
    <div class="topo">
      <span class="icone" :class="{ livre: iconeLivre }" aria-hidden="true"><slot name="icone" /></span>
      <div class="textos">
        <div class="titulo-linha">
          <h3 class="titulo">{{ titulo }}</h3>
          <span v-if="selo" class="selo" :class="{ ligado }">{{ selo }}</span>
        </div>
        <p v-if="descricao" class="descricao">{{ descricao }}</p>
      </div>
      <div v-if="$slots.acao" class="acao"><slot name="acao" /></div>
    </div>

    <div v-if="slots.default && temConteudo(slots.default())" class="corpo">
      <slot />
    </div>
  </section>
</template>

<style scoped>
/* mesmo cartão do admin (.admin .cartao) */
.aj-card {
  display: flex;
  flex-direction: column;
  padding: 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 16px;
  background: rgba(244, 237, 224, 0.035);
}
.topo {
  display: flex;
  align-items: center;
  gap: 16px;
}
.icone {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: rgba(232, 184, 75, 0.1);
  color: var(--gold);
}
.icone.livre {
  overflow: hidden;
  background: transparent;
}
.icone :slotted(svg) {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.textos {
  flex: 1;
  min-width: 0;
}
.titulo-linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.titulo {
  margin: 0;
  font-family: var(--ui);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
}
.descricao {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
/* selo de status, discreto (como o status dos atalhos do admin) */
.selo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.06);
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}
.selo.ligado {
  background: rgba(111, 168, 160, 0.12);
  color: var(--teal);
}
.acao {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
}
/* celular: botão desce para baixo do texto, alinhado com ele; chave liga/desliga fica ao lado */
@media (max-width: 560px) {
  .topo { flex-wrap: wrap; }
  .acao { flex-basis: 100%; padding-left: 56px; }
  .topo:has(> .acao > .interruptor) { flex-wrap: nowrap; }
  .acao:has(> .interruptor) { flex-basis: auto; padding-left: 0; }
}
.corpo {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 16px;
}

/* botão secundário: o contorno do admin (.admin .btn-secundario), compacto */
:slotted(.aj-botao) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 16px;
  border: 1px solid rgba(244, 237, 224, 0.2);
  border-radius: 999px;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
:slotted(.aj-botao:hover),
:slotted(.aj-botao:focus-visible) { border-color: rgba(232, 184, 75, 0.6); background: rgba(232, 184, 75, 0.06); }
:slotted(.aj-botao:disabled) { opacity: 0.5; cursor: default; }

/* ── peças do corpo (vêm pelo slot) ── */
:slotted(.aj-acoes) {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
:slotted(.aj-acoes .btn) {
  flex: 0 0 auto;
}
:slotted(.aj-acoes .btn:disabled) {
  opacity: 0.55;
  pointer-events: none;
}
:slotted(.aj-info) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border-radius: 8px;
  background: rgba(244, 237, 224, 0.04);
  font-size: 12px;
}
:slotted(.aj-info span) {
  color: var(--muted);
}
:slotted(.aj-nota) {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.55;
}
:slotted(.aj-erro) {
  margin: 0;
  padding: 8px 16px;
  border: 1px solid rgba(200, 90, 70, 0.3);
  border-radius: 8px;
  background: rgba(200, 90, 70, 0.08);
  color: #eaa594;
  font-size: 12px;
  line-height: 1.5;
}
/* ação discreta (Sair, Desconectar) */
:slotted(.aj-link) {
  flex: 0 0 auto;
  padding: 8px 4px;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
:slotted(.aj-link:hover) {
  color: var(--cream);
}
:slotted(.aj-link-perigo) {
  color: var(--erro);
}
:slotted(.aj-link-perigo:hover) {
  color: #f0a995;
}
:slotted(.aj-link-centro) {
  align-self: flex-start;
}
:slotted(.aj-link:disabled) {
  opacity: 0.5;
  pointer-events: none;
}
</style>
