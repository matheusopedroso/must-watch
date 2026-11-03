<script setup>
/*
 * A figurinha do tema do momento na logo (utils/temas.js → enfeite): o gorro de Natal em cima do
 * "W", a abóbora do Halloween no pé da logo e a estrela do Oscar brilhando no canto. Vai dentro do
 * link da logo, que precisa de `position: relative` (TopoApp, a logo da Início no celular e a
 * BarraFlutuante). Sem tema (ou desligado em Aparência), não aparece.
 *   <RouterLink class="marca"> <img …> <EnfeiteLogo /> </RouterLink>
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import FiguraTema from '@/components/tema/FiguraTema.vue'

const config = useConfigStore()
const enfeite = computed(() => config.temaAplicado?.enfeite || null)
</script>

<template>
  <FiguraTema v-if="enfeite" :nome="enfeite" class="enfeite-logo" :class="`enfeite-${enfeite}`" />
</template>

<style scoped>
.enfeite-logo { position: absolute; pointer-events: none; filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.5)); }
/* o gorro, torto, em cima do "W" */
.enfeite-gorro { top: -12%; left: -9%; width: 34%; height: auto; aspect-ratio: 48 / 40; transform: rotate(-18deg); }
/* a abóbora sentada no fim do "atch" */
.enfeite-abobora { bottom: -6%; right: -16%; width: 22%; height: auto; aspect-ratio: 1; transform: rotate(10deg); }
/* a estrela no canto de cima, piscando devagar */
.enfeite-estrela {
  top: -14%; right: -12%; width: 18%; height: auto; aspect-ratio: 1; color: #f0c45c;
  animation: brilhar-enfeite 2.8s ease-in-out infinite alternate;
}
@keyframes brilhar-enfeite { from { transform: scale(0.8) rotate(-8deg); opacity: 0.75; } to { transform: scale(1.08) rotate(8deg); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .enfeite-estrela { animation: none; } }
</style>
