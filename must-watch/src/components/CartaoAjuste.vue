<script setup>
// Cartão da tela de Ajustes: ícone, título com selo de status, descrição e corpo.
// Slots: "icone" (svg ou img dentro do quadradinho) e o padrão (corpo).
// Peças prontas para o corpo: .aj-acoes (botões), .aj-info, .aj-nota, .aj-erro,
// .aj-link (ação discreta; + .aj-link-perigo, .aj-link-centro).
defineProps({
  titulo: { type: String, required: true },
  descricao: { type: String, default: '' },
  selo: { type: String, default: '' }, // texto do selo; vazio esconde
  ligado: { type: Boolean, default: false }, // selo verde
  iconeLivre: { type: Boolean, default: false }, // sem o fundo dourado (logo que já tem cor)
})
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
    </div>

    <div v-if="$slots.default" class="corpo">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.aj-card {
  padding: 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(244, 237, 224, 0.05), rgba(244, 237, 224, 0.02));
}
.topo {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}
.icone {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: rgba(232, 184, 75, 0.12);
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
/* título e selo na mesma linha; a descrição ocupa a largura toda embaixo */
.titulo-linha {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}
.titulo {
  margin: 0;
  font-family: var(--display);
  font-size: 16px;
  line-height: 1.2;
}
.descricao {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.55;
}
/* selo de status com bolinha */
.selo {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.06);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}
.selo::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}
.selo.ligado {
  background: rgba(111, 168, 160, 0.12);
  color: var(--teal);
}
.corpo {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 16px;
}

/* ── peças do corpo (vêm pelo slot) ── */
:slotted(.aj-acoes) {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
:slotted(.aj-acoes .btn) {
  flex: 1 1 180px;
  text-align: center;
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
  align-self: center;
}
:slotted(.aj-link:disabled) {
  opacity: 0.5;
  pointer-events: none;
}
</style>
