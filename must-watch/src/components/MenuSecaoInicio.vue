<script setup>
/*
 * "⋮" no cabeçalho de cada faixa da Início: "Ocultar da Início" (com Desfazer) e "Organizar a
 * Início" (abre o mesmo ModalSecoesInicio dos Ajustes). A fixa (Sugestões) só tem organizar.
 * Uso: <MenuSecaoInicio secao="pluto" /> dentro do .cabecalho-secao-nav.
 * Um elemento raiz só (span): classe e estilos de quem usa chegam certo.
 */
import { computed, ref } from 'vue'
import ModalAcoes from './ModalAcoes.vue'
import ModalSecoesInicio from './ModalSecoesInicio.vue'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { SECOES_INICIO, alternarSecao } from '@/utils/secoesInicio'

const props = defineProps({
  secao: { type: String, required: true }, // id em utils/secoesInicio.js
})
const config = useConfigStore()
const ui = useUiStore()
const info = computed(() => SECOES_INICIO.find((s) => s.id === props.secao))
const menuAberto = ref(false)
const organizarAberto = ref(false)

const opcoes = computed(() => [
  ...(info.value?.fixa ? [] : [{
    id: 'ocultar',
    rotulo: 'Ocultar da Início',
    descricao: 'Dá para mostrar de novo em Ajustes → Seções da Início.',
    icone: 'desativar',
  }]),
  { id: 'organizar', rotulo: 'Organizar a Início', descricao: 'Mudar a ordem e escolher as seções.', icone: 'editar' },
])

function escolher(id) {
  if (id === 'organizar') {
    organizarAberto.value = true
    return
  }
  if (id === 'ocultar') {
    const secao = props.secao
    const rotulo = info.value?.rotulo || 'Seção'
    config.home = alternarSecao(config.home, secao, false)
    // a faixa some na hora (e este menu junto); o aviso fica no app
    ui.avisar(`“${rotulo}” saiu da Início`, {
      icone: 'remover',
      desfazer: () => { config.home = alternarSecao(config.home, secao, true) },
    })
  }
}
</script>

<template>
  <span class="menu-secao">
    <button
      class="cabecalho-secao-seta menu-secao-botao"
      type="button"
      :aria-label="`Opções: ${info?.rotulo || 'seção'}`"
      aria-haspopup="dialog"
      :aria-expanded="menuAberto"
      @click="menuAberto = true"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
    </button>
    <ModalAcoes
      :aberto="menuAberto"
      :titulo="info?.rotulo || ''"
      :opcoes="opcoes"
      @escolher="escolher"
      @fechar="menuAberto = false"
    />
    <ModalSecoesInicio :aberto="organizarAberto" @fechar="organizarAberto = false" />
  </span>
</template>

<style scoped>
.menu-secao { display: inline-flex; }
.menu-secao-botao svg { width: 18px; height: 18px; fill: currentColor; }
</style>
