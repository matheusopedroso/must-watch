<script setup>
/*
 * Um ícone do app (utils/icones.js): <IconeApp nome="lupa" class="…" />. Decorativo sempre
 * (aria-hidden): quem dá nome à ação é o botão ou o link em volta. Cor, traço e tamanho vêm
 * do CSS de quem usa — a classe passada cai no <svg>.
 */
import { computed } from 'vue'
import { elementosDoIcone } from '@/utils/icones'

const props = defineProps({ nome: { type: String, required: true } })
const elementos = computed(() => elementosDoIcone(props.nome))
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <component :is="e.tag" v-for="(e, i) in elementos" :key="i" v-bind="e.attrs" />
  </svg>
</template>
