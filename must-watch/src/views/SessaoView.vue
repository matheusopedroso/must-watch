<script setup>
import { computed } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useConfigStore } from '@/stores/config'

const config = useConfigStore()
const hoje = new Date()
const generoDeHoje = computed(() => config.agenda[hoje.getDay()]?.nome ?? '')
const dataExtenso = hoje.toLocaleDateString('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
</script>

<template>
  <CabecalhoTela :titulo="`Hoje é dia de ${generoDeHoje}`" :subtitulo="dataExtenso" />
  <div class="estado">
    <h2>Em construção</h2>
    <p>O sorteio do dia será migrado para cá.</p>
  </div>
</template>
