<script setup>
/*
 * Um ícone do app (utils/icones.js): <IconeApp nome="lupa" class="icon-default" />. Decorativo
 * sempre (aria-hidden): quem dá nome à ação é o botão ou o link em volta.
 * Já nasce no estilo de traço do app (sem preenchimento, cor do texto, traço 2, pontas redondas):
 * são atributos do SVG, então qualquer CSS de quem usa (cor, traço mais fino, preenchido) manda.
 * Tamanho: as classes icon-sx (14px), icon-default (16), icon-sm (18), icon-md (20), icon-lg (24),
 * icon-lgg (32) de assets/tokens/icon.scss — a classe passada cai no <svg aria-hidden="true">.
 */
import { computed } from 'vue'
import { elementosDoIcone } from '@/utils/icones'

const props = defineProps({ nome: { type: String, required: true } })
const elementos = computed(() => elementosDoIcone(props.nome))
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <component :is="e.tag" v-for="(e, i) in elementos" :key="i" v-bind="e.attrs" />
  </svg>
</template>
