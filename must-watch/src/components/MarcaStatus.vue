<script setup>
/*
 * O status do título em cima da capa (Biblioteca, Perfil, Retrospectiva…), igual nos dois cartões
 * (CartaoMidia e FaixaTitulos): um selo redondo no canto de cima à esquerda, com o ícone na cor do
 * status (utils/statusTitulo.js), e — quando há progresso de episódios — uma barra fina no pé da
 * capa. Antes era uma moldura colorida em volta do pôster inteiro: o verde do "assistido" não
 * existia em mais nada do app, e com pouco progresso sobrava só um tiquinho que parecia quebrado.
 * As cores: --status-* (base/_variaveis.scss); o desenho: assets/components/_acoes-cartao.scss.
 *   <MarcaStatus :status="{ id: 'assistindo', fracao: 0.3 }" />
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'

const props = defineProps({
  status: { type: Object, required: true }, // { id, fracao }
})

const ICONES = { assistidos: 'visto', assistindo: 'assistir', 'em-dia': 'sino', pausadas: 'pausar', 'para-assistir': 'relogio' }
const icone = computed(() => ICONES[props.status.id] || 'visto')
const temProgresso = computed(() => props.status.fracao != null && props.status.fracao < 1)
</script>

<template>
  <span class="marca-status" :style="{ '--cor-status': `var(--status-${status.id})` }" aria-hidden="true">
    <IconeApp :nome="icone" />
  </span>
  <span
    v-if="temProgresso"
    class="progresso-status"
    :style="{ '--cor-status': `var(--status-${status.id})`, '--fracao': status.fracao }"
    aria-hidden="true"
  ><i /></span>
</template>
