<script setup>
/* A legenda sugerida de um mosaico (TikTok, Instagram e redes): editável, copiar e voltar à sugerida */
import { MAX_LEGENDA } from '@/utils/mosaicoVoz'

const legenda = defineModel({ type: String, required: true })
defineProps({ editada: { type: Boolean, default: false } })
const emit = defineEmits(['copiar', 'voltar'])
</script>

<template>
  <section class="cartao d-grid gap-sx m-t-default">
    <span class="legenda txt-color-muted rotulo-caps">Legenda sugerida (TikTok, Instagram e redes)</span>
    <textarea v-model="legenda" class="campo w-full" rows="9" :maxlength="MAX_LEGENDA"></textarea>
    <div class="d-flex flex-wrap align-center gap-sx">
      <button class="btn-secundario" type="button" @click="emit('copiar')">Copiar legenda</button>
      <button v-if="editada" class="btn-secundario" type="button" @click="emit('voltar')">Voltar à sugerida</button>
      <small class="txt-color-muted m-l-auto">{{ legenda.length }} de {{ MAX_LEGENDA }}</small>
    </div>
  </section>
</template>

<style scoped>
textarea.campo { font-size: 0.8125rem; }
</style>
