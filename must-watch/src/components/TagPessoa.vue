<script setup>
/*
 * Nome de pessoa em pílula que leva para a página dela (ficha da dublagem, direção, roteiro…).
 *   <TagPessoa nome="Marisa Leal" procurar />            nome sem id: procura nos dubladores do app
 *   <TagPessoa :id="p.id" :nome="p.nome" papel="diretor" />
 *   <TagPessoa :to="rotaEstudio(id)" nome="Delart" />     qualquer outro destino (estúdio)
 * Sem destino, fica pílula de texto (mesmo visual, sem hover). Slot: complemento depois do nome
 * (ex.: o trabalho no roteiro). Estilo global: assets/components/_tag-credito.scss.
 * Nome em cirílico aparece em letras latinas (Игорь Волошин → "Igor Voloshin"; o latino do TMDB
 * quando o aparelho já o tem), com o original na dica — services/nomesLatinos.js → nomeLegivel.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useMapaDeNomes } from '@/composables/useMapaDeNomes'
import { destinoDaPessoa } from '@/utils/destinoPessoa'
import { nomeLegivel } from '@/services/nomesLatinos'

const props = defineProps({
  nome: { type: String, required: true },
  id: { type: [String, Number], default: null },
  papel: { type: String, default: 'ator' }, // 'ator' (dublador e ator) ou 'diretor'
  procurar: { type: Boolean, default: false }, // sem id: acha pelo nome (dubladores) ou página local
  to: { type: [Object, String], default: null }, // destino pronto (estúdio etc.)
})

// o mapa só é montado por quem procura pelo nome
const mapa = props.procurar && !props.id && !props.to ? useMapaDeNomes() : null
const exibido = computed(() => nomeLegivel({ id: props.id, nome: props.nome }))
const dica = computed(() => (exibido.value !== props.nome ? props.nome : undefined))
const destino = computed(() => props.to
  || destinoDaPessoa({ id: props.id, nome: props.nome, papel: props.papel, procurar: props.procurar }, mapa?.value))
</script>

<template>
  <RouterLink v-if="destino" :to="destino" class="tag-credito link alvo-toque" :title="dica">
    {{ exibido }}<slot />
  </RouterLink>
  <span v-else class="tag-credito" :title="dica">{{ exibido }}<slot /></span>
</template>
