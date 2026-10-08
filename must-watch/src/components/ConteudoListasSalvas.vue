<script setup>
/* Aba "Salvas" da tela de Listas: listas de outras pessoas que você salvou (1 leitura para todas) */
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
  <div v-if="!conta.conectadoGoogle" class="estado">
    <h2>Entre para salvar listas</h2>
    <p>As listas de outras pessoas que você salvar ficam aqui, em qualquer aparelho.</p>
    <button class="btn primary radius-md medium m-t-default" type="button" @click="ui.exigirLogin('lista')">Entrar</button>
  </div>
  <GradeListasPublicas v-else-if="carregando || publicas.listaSalvas.length" :listas="publicas.listaSalvas" :carregando="carregando" />
  <div v-else class="estado">
    <h2>Nenhuma lista salva</h2>
    <p>Abra uma lista em Populares, ou pelo link que alguém mandou, e toque em “Salvar lista”.</p>
  </div>
</template>
