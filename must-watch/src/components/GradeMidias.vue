<script setup>
import CartaoMidia from './CartaoMidia.vue'
import { computed } from 'vue'
import { useSemOcultos } from '@/composables/useSemOcultos'
import { useConfigStore } from '@/stores/config'
import { densidadeAplicada } from '@/utils/aparencia'

const props = defineProps({
  midias: { type: Array, default: () => [] },
  esqueletos: { type: Number, default: 0 }, // > 0 mostra cartões "carregando"
  destaque: { type: String, default: null }, // chave do cartão que deve "pulsar"
})

// o que está em "Não me mostre" nem chega a virar cartão
const visiveis = useSemOcultos(() => props.midias)

/* quantos por linha: Perfil → Aparência (utils/aparencia.js) */
const config = useConfigStore()
const colunas = computed(() => {
  const d = densidadeAplicada(config.aparencia)
  return { '--colunas': d.colunas, '--colunas-movel': d.colunasMovel }
})
</script>

<template>
  <div class="grade" :style="colunas">
    <template v-if="esqueletos">
      <div v-for="n in esqueletos" :key="n">
        <div class="esqueleto poster-esq"></div>
        <div class="esqueleto linha-esq"></div>
      </div>
    </template>
    <CartaoMidia
      v-for="m in visiveis"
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
  grid-template-columns: repeat(var(--colunas, 4), minmax(0, 1fr));
  gap: 16px 16px;
padding: 0 16px;
  max-width: 1072px;
margin: 0 auto;
}
@media (max-width: 719px) {
  .grade {
    grid-template-columns: repeat(var(--colunas-movel, 2), minmax(0, 1fr));
  }
}
.poster-esq {
  aspect-ratio: 2 / 3;
border-radius: 8px;
}
.linha-esq {
  height: 14px;
  width: 80%;
border-radius: 8px;
margin-top: 8px;
}
</style>
