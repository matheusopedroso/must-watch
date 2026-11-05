<script setup>
/*
 * "Você quis dizer…?" da Busca: os títulos populares parecidos com o que foi digitado ou falado
 * (composables/useSugestaoBusca.js). Um toque busca o título sugerido.
 */
defineProps({ sugestoes: { type: Array, required: true } })
const emit = defineEmits(['escolher'])
</script>

<template>
  <div v-if="sugestoes.length" class="d-grid gap-sx m-t-default">
    <p class="m-0">Você quis dizer:</p>
    <div class="d-flex flex-wrap justify-center gap-sx">
      <button v-for="s in sugestoes" :key="`${s.tipo}:${s.id}`" class="chip claro" type="button" @click="emit('escolher', s.nome)">{{ s.nome }}</button>
    </div>
  </div>
</template>
