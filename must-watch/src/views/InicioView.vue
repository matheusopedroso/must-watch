<script setup>
/*
 * A "/": quem está no beta vê a Início (HomeView); quem chega sem acesso — visitante, o Google —
 * vê a vitrine do app (VitrineView, baixada só nesse caso). Antes a "/" mandava todo visitante
 * para o /entrar, que não aparece na busca: quem procurava "Must Watch" não achava o site.
 */
import { defineAsyncComponent } from 'vue'
import HomeView from '@/views/HomeView.vue'
import { useContaStore } from '@/stores/conta'

const VitrineView = defineAsyncComponent(() => import('@/views/VitrineView.vue'))
const conta = useContaStore()
</script>

<template>
  <HomeView v-if="conta.acesso" />
  <VitrineView v-else />
</template>
