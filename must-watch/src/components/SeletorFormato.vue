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
  <div class="segmentos" role="radiogroup" aria-label="Formato dos cartões">
    <button
      v-for="o in OPCOES"
      :key="o.id"
      type="button"
      class="segmento"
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
/* a pílula é a dos segmentos (assets/components/_segmentos.scss); no celular (o corte da
   BarraFiltros), só o ícone, senão o "Ordenar" ao lado sai da tela */
@media (max-width: 760px) {
  .segmento { padding: 0 8px; }
  .nome-formato { display: none; }
}
</style>
