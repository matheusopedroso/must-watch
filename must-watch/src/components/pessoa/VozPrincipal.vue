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
})
const principal = computed(() => vozPrincipal(props.vozes, props.totalObras))
</script>

<template>
  <p v-if="principal" class="voz-principal d-flex flex-wrap align-center gap-sx">
    <IconeApp nome="microfone" class="icone" />
    <span class="rotulo">{{ principal.rotulo }}:</span>
    <template v-for="(v, i) in principal.vozes" :key="v.id || v.nome">
      <span v-if="i" class="rotulo">e</span>
      <!-- a vírgula fica colada no nome: se a linha quebrar, o resto começa limpo -->
      <!-- sem id (pessoa sem TMDB e sem id local) o nome fica como texto: o link sem id derruba a tela -->
      <span><component :is="rotaPessoa(v.id) ? RouterLink : 'span'" class="nome" :to="rotaPessoa(v.id, { aba: 'dublados' })">{{ v.nome }}</component><span v-if="principal.texto && i === principal.vozes.length - 1" class="rotulo">,</span></span>
    </template>
    <span v-if="principal.texto" class="rotulo">{{ principal.texto }}</span>
  </p>
</template>

<style scoped>
.voz-principal { margin: 0 0 16px; font-family: var(--ui); font-size: 14px; }
.icone { width: 16px; height: 16px; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.rotulo { color: rgba(var(--cream-rgb), 0.72); }
.nome { color: var(--gold); font-weight: 700; text-decoration: none; }
.nome:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
