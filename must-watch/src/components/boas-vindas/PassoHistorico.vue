<script setup>
/*
 * Boas-vindas → "Traga o que você já viu": os mesmos cartões de Perfil → Conta. O Trakt sai do
 * app para autorizar e volta para cá (utils/boasVindas.js → retornoDoTrakt), já no mesmo passo.
 */
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import LetterboxdImportar from '@/components/ajustes/LetterboxdImportar.vue'
import NetflixImportar from '@/components/ajustes/NetflixImportar.vue'
</script>

<template>
  <div class="d-grid gap-sx">
    <TraktIntegracao />
    <LetterboxdImportar />
    <NetflixImportar />
    <p class="nota txt-color-muted">Não usa nenhum deles? Sem problema: é só marcar como visto pelo app.</p>
  </div>
</template>

<style scoped>
.nota { margin: 8px 0 0; font-size: 0.75rem; line-height: 1.5; }
</style>
