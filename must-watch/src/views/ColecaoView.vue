<script setup>
/*
 * /colecao/:slug — uma coleção montada pelo admin (utils/colecoes.js): uma franquia que mistura
 * filmes e séries ou uma temática ("Terror dos anos 80"). A página em si é
 * components/colecao/PaginaColecao.vue (a mesma da franquia automática do TMDB).
 *
 * 1 leitura (colecoes/{slug}, guardada no aparelho por 6 horas); os títulos já vêm com nota, data
 * e gêneros, então nada vai ao TMDB.
 */
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PaginaColecao from '@/components/colecao/PaginaColecao.vue'
import { carregarColecao } from '@/repositorios/colecoes'
import { tipoDoErro } from '@/utils/erroCarregar'

const route = useRoute()
const colecao = ref(null)
const erro = ref(null)
async function abrir(slug) {
  colecao.value = null
  erro.value = null
  try {
    const dados = await carregarColecao(slug)
    if (route.params.slug !== slug) return
    if (dados?.titulos?.length) colecao.value = dados
    else erro.value = 'nao-existe'
  } catch (e) {
    if (route.params.slug === slug) erro.value = tipoDoErro(e)
  }
}
watch(() => route.params.slug, abrir, { immediate: true })
</script>

<template>
  <PaginaColecao
    :tipo="colecao?.tipo || 'tema'"
    :nome="colecao?.nome || ''"
    :sinopse="colecao?.descricao || ''"
    :fundo="colecao?.fundo || null"
    :itens="colecao?.titulos || []"
    :carregando="!colecao && !erro"
    :erro="erro"
    @tentar="abrir(route.params.slug)"
    :numerada="Boolean(colecao?.numerada)"
    :texto-ordem="colecao?.numerada ? 'Na ordem para assistir' : ''"
    :origem="{ tipo: 'colecao', id: route.params.slug }"
  />
</template>
