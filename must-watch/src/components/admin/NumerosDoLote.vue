<script setup>
/* Os totais da importação em lote (ImportacaoLoteView.vue). Estilo em assets/admin.css (.numeros). */
defineProps({ totais: { type: Object, required: true } })
</script>

<template>
  <section class="numeros">
    <div><strong>{{ totais.processadas }}</strong><span>páginas</span></div>
    <div class="ok"><strong>{{ totais.importadas }}</strong><span>títulos importados</span></div>
    <div class="ok"><strong>{{ totais.atores }}</strong><span>atores com dublador</span></div>
    <div v-if="totais.dublanetAtores" class="ok"><strong>{{ totais.dublanetAtores }}</strong><span>do DubLanet ({{ totais.dublanetTitulos }} {{ totais.dublanetTitulos === 1 ? 'título' : 'títulos' }})</span></div>
    <div><strong>{{ totais.puladas || 0 }}</strong><span>puladas (já feitas)</span></div>
    <div><strong>{{ totais.jaTinham }}</strong><span>já tinham</span></div>
    <div><strong>{{ totais.semCorrespondencia }}</strong><span>sem correspondência</span></div>
    <div :class="{ erro: totais.erros }"><strong>{{ totais.erros }}</strong><span>erros</span></div>
  </section>
</template>
