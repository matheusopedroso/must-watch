<script setup>
/*
 * Faixa de títulos da aba Detalhes da pessoa ("Conhecido por", "Lançamentos mais recentes"):
 * a MESMA faixa da Início (FaixaTitulos + useFaixaMidias) — cartão, formato pôster/cena,
 * "Não me mostre" e o arrastar iguais. As obras já vêm carregadas pela página: sem consulta.
 *   info: (obra) => texto da linha de baixo do cartão (ex.: "Voz de Woody")
 *   personagens: (obra) => os rostos dos personagens no canto do pôster ([{ nome, imagem }]; opcional)
 *   total: quantos há ao todo — com ele, o "Ver tudo (N)" no cabeçalho (emite `ver-tudo`), que leva
 *          à lista completa (TrabalhosPessoaView); a faixa mostra no máximo LIMITE.
 */
import { useUiStore } from '@/stores/ui'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import IconeApp from '@/components/IconeApp.vue'
import { numero } from '@/utils/numeros'

const props = defineProps({
  id: { type: String, required: true },
  titulo: { type: String, required: true },
  icone: { type: String, required: true }, // nome em utils/icones.js
  obras: { type: Array, default: () => [] },
  info: { type: Function, default: (o) => o.ano || '' },
  personagens: { type: Function, default: null },
  total: { type: Number, default: 0 },
})
defineEmits(['ver-tudo'])
const LIMITE = 20

const ui = useUiStore()
const { formato, itens } = useFaixaMidias(() => props.obras.slice(0, LIMITE), (o) => ({ info: props.info(o), personagens: props.personagens?.(o) || null }))
</script>

<template>
  <!-- minimo 1: na pessoa, um título só já diz algo (na Início, a faixa some com menos de 3) -->
  <FaixaTitulos
    :id="id"
    class="bloco-pessoa"
    :titulo="titulo"
    :itens="itens"
    :formato="formato"
    :minimo="1"
    nome-uma-linha
    :rotulo="titulo"
    @abrir="ui.abrirDetalhes"
  >
    <template #icone>
      <span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp :nome="icone" /></span>
    </template>
    <template v-if="total" #acao>
      <button class="cabecalho-secao-link" type="button" @click="$emit('ver-tudo')">Ver tudo ({{ numero(total) }})</button>
    </template>
  </FaixaTitulos>
</template>
