<script setup>
/*
 * A prévia que o Admin mostra na moldura de celular (composables/usePreviaEmQuadro.js): os dados
 * vêm de quem abriu, ainda sem salvar, por mensagem — nada é lido do banco. Só admin (meta.admin).
 *   /previa/especial  a página especial (EditorEspecial.vue → Visualizar → Celular)
 *   /previa/colecao   a coleção montada da lista (ModalColecaoDaLista.vue → "Ver no celular")
 * Aberta fora do iframe, fica no "Montando a prévia…".
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PaginaEspecial from '@/components/especial/PaginaEspecial.vue'
import PaginaColecao from '@/components/colecao/PaginaColecao.vue'
import { useReceberPrevia } from '@/composables/usePreviaEmQuadro'

const route = useRoute()
const tipo = computed(() => route.params.tipo)
const especial = useReceberPrevia('especial')
const colecao = useReceberPrevia('colecao')
</script>

<template>
  <PaginaEspecial v-if="tipo === 'especial' && especial" :especial="especial" previa />
  <PaginaColecao
    v-else-if="tipo === 'colecao' && colecao"
    :tipo="colecao.tipo"
    :nome="colecao.nome"
    :sinopse="colecao.descricao"
    :fundo="colecao.fundo"
    :itens="colecao.titulos"
    :numerada="colecao.numerada"
    :texto-ordem="colecao.numerada ? 'Na ordem para assistir' : ''"
  />
  <p v-else class="txt-color-muted p-md m-0" aria-busy="true">Montando a prévia…</p>
</template>
