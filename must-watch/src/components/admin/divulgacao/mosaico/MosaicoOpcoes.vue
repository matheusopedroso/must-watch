<script setup>
/* O formato e a cor dos mosaicos de Divulgação (o da voz e o do personagem) */
import { CORES } from '@/utils/cartaoDivulgacao'
import { FORMATOS_MOSAICO } from '@/utils/mosaicoVoz'

const formato = defineModel('formato', { type: String, required: true })
const cor = defineModel('cor', { type: String, required: true })
</script>

<template>
  <div class="d-grid gap-sx">
    <span class="legenda txt-color-muted rotulo-caps">Formato</span>
    <div class="d-flex flex-wrap gap-sx">
      <button v-for="(f, id) in FORMATOS_MOSAICO" :key="id" class="chip" :class="{ ativo: formato === id }" type="button" :aria-pressed="formato === id" @click="formato = id">{{ f.rotulo }}</button>
    </div>
  </div>
  <div class="d-grid gap-sx">
    <span class="legenda txt-color-muted rotulo-caps">Cor</span>
    <div class="d-flex flex-wrap gap-sx">
      <button
        v-for="c in CORES" :key="c.id" class="chip d-flex align-center gap-sx" :class="{ ativo: cor === c.cor }" type="button"
        :aria-pressed="cor === c.cor" @click="cor = c.cor"
      ><span class="amostra radius-full" :style="{ background: c.cor }" />{{ c.rotulo }}</button>
    </div>
  </div>
</template>

<style scoped>
.amostra { width: 12px; height: 12px; flex: 0 0 12px; }
</style>
