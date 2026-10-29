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

const route = useRoute()
const colecao = ref(null)
const erro = ref(null)
watch(() => route.params.slug, async (slug) => {
  colecao.value = null
  erro.value = null
  try {
    const dados = await carregarColecao(slug)
    if (route.params.slug !== slug) return
    if (dados?.titulos?.length) colecao.value = dados
    else erro.value = { titulo: 'Coleção não encontrada', texto: 'Ela pode ter saído do ar.' }
  } catch {
    erro.value = { titulo: 'Não deu para carregar a coleção', texto: 'Volte e tente abrir de novo.' }
  }
}, { immediate: true })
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
    :numerada="Boolean(colecao?.numerada)"
    :texto-ordem="colecao?.numerada ? 'Na ordem para assistir' : ''"
  />
</template>
