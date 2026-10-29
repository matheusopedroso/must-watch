<script setup>
/*
 * Pôster | Cena: o formato dos cartões da grade desta tela, ao lado do "Ordenar" (BarraFiltros),
 * cada um com o ícone e o nome (no celular, só o ícone: o nome fica na dica e no leitor de tela).
 * Quem usa liga no composables/useFormatoDaTela.js (a escolha fica na conta, só para a tela).
 *   <SeletorFormato v-model="formato" />
 */
import IconeApp from '@/components/IconeApp.vue'

const modelo = defineModel({ type: String, default: 'poster' })
const OPCOES = [
  { id: 'poster', rotulo: 'Pôster', icone: 'formato-poster' },
  { id: 'cena', rotulo: 'Cena', icone: 'formato-cena' },
]
</script>

<template>
  <div class="seletor-formato d-inline-flex align-center radius-pilula" role="radiogroup" aria-label="Formato dos cartões">
    <button
      v-for="o in OPCOES"
      :key="o.id"
      type="button"
      class="opcao d-inline-flex align-center gap-sx radius-pilula"
      :class="{ ativa: modelo === o.id }"
      role="radio"
      :aria-checked="modelo === o.id"
      :aria-label="o.rotulo"
      :title="o.rotulo"
      @click="modelo = o.id"
    >
      <IconeApp :nome="o.icone" /><span class="nome-formato">{{ o.rotulo }}</span>
    </button>
  </div>
</template>

<style scoped>
/* a mesma moldura do "Ordenar" (BotaoOrdenar.vue), com os dois formatos dentro */
.seletor-formato {
  flex: 0 0 auto;
  padding: 4px;
  gap: 4px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04);
}
.opcao {
  height: 32px;
  padding: 0 16px;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.opcao:hover { color: var(--cream); }
/* o escolhido: creme com o texto escuro, como o chip ligado dos filtros (FiltroStatus) */
.opcao.ativa { background: var(--cream); color: var(--ink); }
.opcao:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.opcao svg { width: 16px; height: 16px; }
/* celular (o corte da BarraFiltros): só o ícone, senão o "Ordenar" ao lado sai da tela */
@media (max-width: 760px) {
  .opcao { padding: 0 8px; }
  .nome-formato { display: none; }
}
</style>
