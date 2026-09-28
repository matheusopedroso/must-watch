<script setup>
import CartaoMidia from './CartaoMidia.vue'

defineProps({
  midias: { type: Array, default: () => [] },
  esqueletos: { type: Number, default: 0 }, // > 0 mostra cartões "carregando"
  destaque: { type: String, default: null }, // chave do cartão que deve "pulsar"
})
</script>

<template>
  <div class="grade">
    <template v-if="esqueletos">
      <div v-for="n in esqueletos" :key="n">
        <div class="esqueleto poster-esq"></div>
        <div class="esqueleto linha-esq"></div>
      </div>
    </template>
    <CartaoMidia
      v-for="m in midias"
      v-else
      :key="m.chave"
      :midia="m"
      :class="{ destaque: m.chave === destaque }"
    />
  </div>
</template>

<style scoped>
.grade {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 18px 14px;
  padding: 0 16px;
  max-width: 1072px;
  margin: 0 auto;
}
@media (max-width: 719px) {
  .grade {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.poster-esq {
  aspect-ratio: 2 / 3;
  border-radius: 10px;
}
.linha-esq {
  height: 14px;
  width: 80%;
  border-radius: 7px;
  margin-top: 10px;
}
</style>
