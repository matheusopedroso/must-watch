<script setup>
/*
 * /franquia/:id — a franquia automática, da coleção do TMDB (Harry Potter, Hellraiser…): os filmes
 * em ordem de lançamento, numerados. A página em si é components/colecao/PaginaColecao.vue (a mesma
 * das coleções montadas pelo admin, views/ColecaoView.vue).
 *
 * Chega pelo "Ver a franquia" da seção Coleção da página do filme (ColecaoTitulo.vue) e pela faixa
 * Coleções da Início. 1 consulta ao TMDB (a mesma da seção Coleção, em cache).
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PaginaColecao from '@/components/colecao/PaginaColecao.vue'
import { franquiaDoTmdb } from '@/services/tmdb/relacionados'
import { nomeDaFranquia } from '@/utils/franquia'
import { tipoDoErro } from '@/utils/erroCarregar'

const route = useRoute()
const franquia = ref(null)
const erro = ref(null)
async function abrir(id) {
  franquia.value = null
  erro.value = null
  try {
    const dados = await franquiaDoTmdb(id)
    if (String(route.params.id) === String(id)) franquia.value = dados
  } catch (e) {
    if (String(route.params.id) === String(id)) erro.value = tipoDoErro(e)
  }
}
watch(() => route.params.id, abrir, { immediate: true })

const nome = computed(() => nomeDaFranquia(franquia.value?.nome))
</script>

<template>
  <PaginaColecao
    tipo="franquia"
    :nome="nome"
    :sinopse="franquia?.sinopse || ''"
    :fundo="franquia?.fundo || null"
    :itens="franquia?.filmes || []"
    :carregando="!franquia && !erro"
    :erro="erro"
    @tentar="abrir(route.params.id)"
    numerada
    texto-ordem="Em ordem de lançamento"
    :origem="{ tipo: 'franquia', id: route.params.id }"
  />
</template>
