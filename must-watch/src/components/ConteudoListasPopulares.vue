<script setup>
/* Aba "Populares" da tela de Listas: as listas públicas mais salvas (20 leituras, guardadas 30 min) */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { onMounted } from 'vue'
import GradeListasPublicas from './GradeListasPublicas.vue'
import { useListasPublicasStore } from '@/stores/listasPublicas'

const publicas = useListasPublicasStore()
onMounted(() => publicas.carregarPopulares())
</script>

<template>
  <GradeListasPublicas v-if="publicas.carregandoPopulares || publicas.populares.length" :listas="publicas.populares" :carregando="publicas.carregandoPopulares" />
  <EstadoVazio
    v-else
    titulo="Ainda não há listas populares"
    texto="Torne uma lista sua pública (na página da lista) e ela pode aparecer aqui quando outras pessoas salvarem." />
</template>
