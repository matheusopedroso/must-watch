<script setup>
/*
 * Cabeçalho das seções da Início: ícone redondo + título à esquerda, setas e "⋮" à direita.
 * Era montado na mão em 4 lugares (FaixaTitulos, Continuar Assistindo, Agora na Pluto e as
 * Sugestões da HomeView); agora sai daqui, e o visual muda num lugar só.
 *
 *   <CabecalhoSecao id="continuar" titulo="Continuar Assistindo" icone="▶" secao-inicio="continuar"
 *     :pode-voltar="trilho.podeVoltar.value" :pode-avancar="trilho.podeAvancar.value"
 *     @voltar="trilho.rolar(-1)" @avancar="trilho.rolar(1)" />
 *
 * O <h1> da Início é o das Sugestões (nivel="h1"); as outras seções são <span>, porque o
 * título da página já está no banner.
 * Slots: "icone" troca o ícone (ex.: foto do dublador); "acao" ("Ver tudo") entra por último, rente ao
 * canto: no PC as setas e o "⋮" só aparecem com o mouse, e o espaço deles fica à esquerda do link.
 * `total`: a quantidade, em cinza ao lado do nome ("Continuar assistindo 4"); sem ele, nada.
 *   `unidade`: o que se conta, para o leitor de tela ("5 vozes"); padrão: títulos.
 * O estilo fica no CSS global (assets/components/_cabecalho-secao.scss).
 */
import { computed } from 'vue'
import MenuSecaoInicio from './MenuSecaoInicio.vue'
import { plural } from '@/utils/numeros'

const props = defineProps({
  id: { type: String, required: true }, // vira "<id>-titulo", para o aria-labelledby da seção
  titulo: { type: String, required: true },
  icone: { type: String, default: '✦' },
  nivel: { type: String, default: 'span' }, // 'h1' só no título principal da Início
  secaoInicio: { type: String, default: '' }, // id em utils/secoesInicio.js: mostra o "⋮"
  total: { type: Number, default: null }, // quantos há na seção (em cinza, ao lado do nome)
  unidade: { type: Array, default: () => ['título', 'títulos'] }, // [singular, plural] do total, para o leitor de tela
  setas: { type: Boolean, default: true },
  podeVoltar: { type: Boolean, default: false },
  podeAvancar: { type: Boolean, default: false },
  // rótulos das setas para leitores de tela; sem isto, usa o título
  rotuloVoltar: { type: String, default: '' },
  rotuloAvancar: { type: String, default: '' },
})
defineEmits(['voltar', 'avancar'])
const rotuloDoTotal = computed(() => plural(props.total, props.unidade[0], props.unidade[1]))
</script>

<template>
  <div class="cabecalho-secao">
    <component :is="nivel" class="cabecalho-secao-titulo">
      <slot name="icone"><span class="cabecalho-secao-icone" aria-hidden="true">{{ icone }}</span></slot>
      <span :id="`${id}-titulo`">{{ titulo }}</span>
      <span v-if="total" class="cabecalho-secao-total" :aria-label="rotuloDoTotal">{{ total }}</span>
    </component>
    <span class="cabecalho-secao-nav">
      <template v-if="setas">
        <button
          class="cabecalho-secao-seta"
          type="button"
          :aria-label="rotuloVoltar || `Voltar: ${titulo}`"
          :disabled="!podeVoltar"
          @click="$emit('voltar')"
        >‹</button>
        <button
          class="cabecalho-secao-seta"
          type="button"
          :aria-label="rotuloAvancar || `Avançar: ${titulo}`"
          :disabled="!podeAvancar"
          @click="$emit('avancar')"
        >›</button>
      </template>
      <MenuSecaoInicio v-if="secaoInicio" :secao="secaoInicio" />
      <slot name="acao" />
    </span>
  </div>
</template>
