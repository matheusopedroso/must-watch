<script setup>
/*
 * A barra de filtros da página especial (a mesma BarraFiltros das listas): o seu status, "Com
 * dublagem" e "Nos meus streamings" à esquerda; Pôster | Cena e Ordenar à direita. Os filtros e a
 * ordem vêm de composables/useFiltrosDoEspecial.js (na URL), que a PaginaEspecial cria e entrega
 * por provide/inject (CHAVE_FILTROS); quem aplica é cada seção.
 *   <FiltrosEspecial v-model:formato="formato" :titulo="especial.titulo" />
 */
import { computed, inject, ref } from 'vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import ChipDublagem from '@/components/ChipDublagem.vue'
import ChipStreaming from '@/components/ChipStreaming.vue'
import SeletorFormato from '@/components/SeletorFormato.vue'
import BotaoOrdenar from '@/components/BotaoOrdenar.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import { ORDENS_ESPECIAL } from '@/utils/ordenarLista'
import { CHAVE_FILTROS } from '@/composables/useFiltrosDoEspecial'

defineProps({
  titulo: { type: String, default: '' }, // o nome da página (subtítulo do "Ordenar")
  comOrdem: { type: Boolean, default: true },
})
const filtros = inject(CHAVE_FILTROS)
const formato = defineModel('formato', { type: String, default: 'poster' })

const ordensAbertas = ref(false)
const opcoesDeOrdem = computed(() => ORDENS_ESPECIAL.map((o) => ({ id: o.id, rotulo: o.rotulo, icone: o.icone, ativa: o.id === filtros.ordem.value })))
function escolherOrdem(id) {
  filtros.ordem.value = id
  ordensAbertas.value = false
}
</script>

<template>
  <BarraFiltros class="filtros-especial">
    <FiltroStatus v-if="filtros.opcoesStatus.value.length > 1" v-model="filtros.status.value" :opcoes="filtros.opcoesStatus.value" />
    <span v-if="filtros.opcoesStatus.value.length > 1" class="divisor-filtros" aria-hidden="true" />
    <ChipDublagem v-model="filtros.dublagem.ativo" :carregando="filtros.dublagem.esperando" />
    <ChipStreaming v-model="filtros.streaming.ativo" :rotulo="filtros.streaming.rotulo" :carregando="filtros.streaming.esperando" />
    <template #direita>
      <SeletorFormato v-model="formato" />
      <BotaoOrdenar v-if="comOrdem" :atual="filtros.infoOrdem.value.rotulo" :ativo="filtros.ordem.value !== 'manual'" @click="ordensAbertas = true" />
    </template>
  </BarraFiltros>
  <ModalAcoes :aberto="ordensAbertas" titulo="Ordenar" :subtitulo="titulo" :opcoes="opcoesDeOrdem" @escolher="escolherOrdem" @fechar="ordensAbertas = false" />
</template>
