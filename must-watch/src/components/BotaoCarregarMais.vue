<script setup>
// "Carregar mais" no fim das listas paginadas. Quem usa decide quando mostrar (v-if).
defineProps({
  restantes: { type: Number, default: 0 }, // 0: não mostra a contagem
})
const emit = defineEmits(['carregar'])
</script>

<template>
  <div class="carregar-mais">
    <button class="btn primary-line" type="button" @click="emit('carregar')">
      Carregar mais<template v-if="restantes"> ({{ restantes }})</template>
    </button>
  </div>
</template>

<style scoped>
.carregar-mais {
  display: flex;
  justify-content: center;
  margin-top: 24px;
}
.btn {
  min-width: 170px;
  justify-content: center;
}
</style>
