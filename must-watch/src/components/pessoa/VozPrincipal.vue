<script setup>
/*
 * Página do ator: "Voz mais frequente no Brasil: Guilherme Briggs, em 12 de 15 títulos", logo
 * abaixo do nome, com link para o dublador. Sai do que a página já carregou (as vozes do ator):
 * nenhuma leitura a mais. A regra (empates, um título só): utils/detalhesPessoa.js → vozPrincipal.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { vozPrincipal } from '@/utils/detalhesPessoa'
import { rotaPessoa } from '@/utils/rotasPessoa'

const props = defineProps({
  vozes: { type: Array, default: () => [] },
  totalObras: { type: Number, default: 0 },
  pessoa: { type: Object, default: null }, // { id, nome }: a própria pessoa não é a voz dela mesma
})
const principal = computed(() => vozPrincipal(props.vozes, props.totalObras, props.pessoa))
</script>

<template>
  <p v-if="principal" class="voz-principal d-flex flex-wrap align-center gap-sx">
    <IconeApp nome="microfone" class="icone" />
    <span class="rotulo">{{ principal.rotulo }}:</span>
    <template v-for="(v, i) in principal.vozes" :key="v.id || v.nome">
      <span v-if="i" class="rotulo">e</span>
      <!-- a vírgula fica colada no nome: se a linha quebrar, o resto começa limpo -->
      <!-- sem id (pessoa sem TMDB e sem id local) o nome fica como texto: o link sem id derruba a tela -->
      <span><component :is="rotaPessoa(v.id) ? RouterLink : 'span'" class="nome" :to="rotaPessoa(v.id)">{{ v.nome }}</component><span v-if="principal.texto && i === principal.vozes.length - 1" class="rotulo">,</span></span>
    </template>
    <span v-if="principal.texto" class="rotulo">{{ principal.texto }}</span>
  </p>
</template>

<style scoped>
.voz-principal { margin: 0 0 16px; font-family: var(--ui); font-size: 0.875rem; }
.icone { width: 16px; height: 16px; stroke: var(--gold); stroke-width: 1.8; }
.rotulo { color: rgba(var(--cream-rgb), 0.72); }
.nome { color: var(--gold); font-weight: 700; text-decoration: none; }
.nome:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
