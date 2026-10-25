<script setup>
/*
 * A sinopse no banner das páginas de título e temporada: três linhas e "Mostrar mais" (só quando
 * o texto é longo). O estilo é global (assets/components/_hero-banner.scss), porque o banner é o
 * mesmo nas duas telas.
 */
import { ref, watch } from 'vue'

const props = defineProps({
  texto: { type: String, default: '' },
  idioma: { type: String, default: '' }, // sem tradução: o idioma em que veio ("inglês")
  lingua: { type: String, default: null }, // código para o atributo lang
})
const aberta = ref(false)
watch(() => props.texto, () => { aberta.value = false })
const id = `sinopse-${Math.random().toString(36).slice(2, 8)}`
</script>

<template>
  <template v-if="texto">
    <p v-if="idioma" class="banner-sinopse-idioma m-0">Sem tradução para o Brasil: sinopse em {{ idioma }}.</p>
    <p :id="id" class="banner-sinopse m-0" :class="{ aberta }" :lang="lingua || null">{{ texto }}</p>
    <button
      v-if="texto.length > 220"
      class="banner-ler-mais"
      type="button"
      :aria-controls="id"
      :aria-expanded="aberta"
      @click="aberta = !aberta"
    >{{ aberta ? 'Mostrar menos' : 'Mostrar mais' }}</button>
  </template>
</template>
