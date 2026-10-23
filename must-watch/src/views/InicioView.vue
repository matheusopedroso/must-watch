<script setup>
/*
 * A "/": quem está no beta vê a Início (HomeView); quem chega sem acesso — visitante, o Google —
 * vê a vitrine do app (VitrineView). Antes a "/" mandava todo visitante para o /entrar, que não
 * aparece na busca: quem procurava "Must Watch" não achava o site.
 * As duas são baixadas sob demanda: o visitante não baixa a Início inteira (que puxava ~40
 * arquivos na abertura) e quem está no beta não baixa a vitrine. Para o beta não esperar, o
 * main.js já pede o código da Início assim que sabe que a pessoa tem acesso (CARREGAR_INICIO).
 */
import { defineAsyncComponent } from 'vue'
import { useContaStore } from '@/stores/conta'
import { CARREGAR_INICIO, CARREGAR_VITRINE } from '@/views/carregarInicio'

const HomeView = defineAsyncComponent(CARREGAR_INICIO)
const VitrineView = defineAsyncComponent(CARREGAR_VITRINE)
const conta = useContaStore()
</script>

<template>
  <HomeView v-if="conta.acesso" />
  <VitrineView v-else />
</template>
