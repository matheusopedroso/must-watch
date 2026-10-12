<script setup>
/* Aba "Salvas" da tela de Listas: listas de outras pessoas que você salvou (1 leitura para todas) */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { onMounted, ref } from 'vue'
import GradeListasPublicas from './GradeListasPublicas.vue'
import { useListasPublicasStore } from '@/stores/listasPublicas'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const publicas = useListasPublicasStore()
const conta = useContaStore()
const ui = useUiStore()
const carregando = ref(false)

onMounted(async () => {
  if (!conta.conectadoGoogle) return
  carregando.value = true
  try { await publicas.carregarSalvas() } finally { carregando.value = false }
})
</script>

<template>
  <EstadoVazio
    v-if="!conta.conectadoGoogle"
    titulo="Entre para salvar listas"
    texto="As listas de outras pessoas que você salvar ficam aqui, em qualquer aparelho.">
    <button class="btn primary radius-md medium m-t-default" type="button" @click="ui.exigirLogin('lista')">Entrar</button>
  </EstadoVazio>
  <GradeListasPublicas v-else-if="carregando || publicas.listaSalvas.length" :listas="publicas.listaSalvas" :carregando="carregando" />
  <EstadoVazio
    v-else
    titulo="Nenhuma lista salva"
    texto="Abra uma lista em Populares, ou pelo link que alguém mandou, e toque em “Salvar lista”." />
</template>
