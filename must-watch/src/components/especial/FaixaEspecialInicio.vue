<script setup>
/*
 * Início: o especial em destaque (Admin → Especiais → "Destacar na Início"), no mesmo painel da
 * faixa do tema (assets/components/_painel-tema.scss), com as cores do tema do especial e o
 * "Ver o especial". Os títulos são os da primeira seção de títulos dele (os escolhidos à mão e a
 * automática completando: composables/useTitulosDaSecao.js).
 * O especial e a seção vêm em indices/tema → destaque (stores/tema.js, que o app já lê): nenhuma
 * leitura a mais. Só o TMDB da parte automática, em cache. A HomeView o põe logo depois das
 * Sugestões (utils/secoesInicio.js → comFaixaDoTema) enquanto o destaque vale.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import IconeApp from '@/components/IconeApp.vue'
import FiguraTema from '@/components/tema/FiguraTema.vue'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useTitulosDaSecao } from '@/composables/useTitulosDaSecao'
import { useUiStore } from '@/stores/ui'
import { estiloDoTema } from '@/utils/especiais'
import { temaPorId } from '@/utils/temas'

const props = defineProps({
  destaque: { type: Object, required: true }, // indices/tema → destaque (utils/especiais.js → destaqueDosEspeciais)
})
const ui = useUiStore()

const tema = computed(() => temaPorId(props.destaque.tema))
const estilo = computed(() => estiloDoTema(props.destaque.tema))
const { midias, esperando } = useTitulosDaSecao(() => props.destaque.secao)
const { formato, itens } = useFaixaMidias(() => midias.value, (m) => ({ info: m.ano || '' }))
const aparece = computed(() => esperando.value || itens.value.length >= 3)
</script>

<template>
  <div v-if="aparece" class="painel-tema position-relative overflow-hidden radius-default p-default m-b-md" :class="{ 'destaque-local': tema }" :style="estilo">
    <span v-if="tema" class="painel-tema-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
    <FaixaTitulos
      :id="`inicio-especial-${destaque.slug}`"
      :titulo="destaque.titulo"
      :itens="itens"
      :formato="formato"
      :carregando="esperando"
      :rotulo="destaque.subtitulo || 'Especial Must Watch'"
      @abrir="ui.abrirDetalhes"
    >
      <template #icone>
        <span v-if="tema" class="cabecalho-secao-icone com-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
        <span v-else class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="estrela" /></span>
      </template>
      <template #acao>
        <RouterLink class="cabecalho-secao-link" :to="{ name: 'especial', params: { slug: destaque.slug } }">Ver o especial</RouterLink>
      </template>
    </FaixaTitulos>
  </div>
</template>
