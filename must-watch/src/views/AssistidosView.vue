<script setup>
import { computed } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useHistoricoStore } from '@/stores/historico'
import { plural } from '@/utils/midia'

const historico = useHistoricoStore()
const subtitulo = computed(() =>
  historico.total ? plural(historico.total, 'título', 'títulos') : 'nada ainda',
)
</script>

<template>
  <CabecalhoTela titulo="Assistidos" :subtitulo="subtitulo" />
  <div class="estado">
    <h2>Em construção</h2>
    <p>O histórico e as estatísticas serão migrados para cá.</p>
  </div>
</template>
