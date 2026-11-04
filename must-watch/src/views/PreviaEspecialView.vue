<script setup>
/*
 * A prévia de uma página especial que o Admin → Especiais mostra na moldura de celular
 * (EditorEspecial.vue → "Celular"). Não lê nada do banco: o especial vem do editor, ainda sem
 * salvar, por mensagem (composables/usePreviaEmQuadro.js). Só admin (meta.admin no router).
 * Aberta fora do iframe, fica no "Montando a prévia…".
 */
import PaginaEspecial from '@/components/especial/PaginaEspecial.vue'
import { useReceberPrevia } from '@/composables/usePreviaEmQuadro'

const especial = useReceberPrevia('especial')
</script>

<template>
  <PaginaEspecial v-if="especial" :especial="especial" previa />
  <p v-else class="txt-color-muted p-md m-0" aria-busy="true">Montando a prévia…</p>
</template>
