<script setup>
/* A prévia de um mosaico, com o aviso (carregando, falta escolher, erro) e o baixar/compartilhar */
defineProps({
  previa: { type: Object, default: null },
  gerando: { type: Boolean, default: false },
  aviso: { type: String, default: '' },
  proporcao: { type: String, required: true },
  arquivo: { type: Object, required: true }, // useArquivoImagem
})
</script>

<template>
  <section class="cartao palco d-grid gap-default justify-items-center">
    <div class="quadro position-relative" :style="{ aspectRatio: proporcao }">
      <img v-if="previa" class="previa radius-default" :class="{ refazendo: gerando }" :src="previa.url" alt="Prévia do mosaico" />
      <div v-else class="esqueleto previa radius-default" aria-hidden="true" />
      <p v-if="aviso" class="aviso-previa p-default txt-align-center radius-default">{{ aviso }}</p>
    </div>
    <div class="d-flex flex-wrap align-center justify-center gap-sx">
      <button class="btn-secundario" type="button" :disabled="!previa" @click="arquivo.baixar">Baixar</button>
      <button v-if="arquivo.podeCompartilhar.value" class="btn-principal" type="button" :disabled="!previa" @click="arquivo.compartilhar('Must Watch')">Compartilhar</button>
    </div>
  </section>
</template>

<style scoped>
.palco { min-height: 320px; }
.justify-items-center { justify-items: center; }
.quadro { width: min(360px, 100%); }
.previa { display: block; width: 100%; height: 100%; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); transition: opacity 0.2s; }
.previa.refazendo { opacity: 0.6; }
.aviso-previa {
  position: absolute; inset: auto 16px 16px; margin: 0;
  background: rgba(var(--veu-rgb), 0.8); color: var(--cream); font-size: 0.75rem; line-height: 1.5;
}
</style>
