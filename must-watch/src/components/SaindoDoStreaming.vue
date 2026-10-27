<script setup>
/*
 * Início: "Saindo do streaming" — o que está no seu Quero ver ou nas suas listas e sai de um
 * catálogo de assinatura ou grátis nos próximos 30 dias ("Último dia", "Até sexta", "Até 14/11").
 * Custo: 1 leitura de indices/saindoDoStreaming por aparelho por dia, e só para quem tem algo
 * guardado (a faixa só se monta ao chegar perto da tela, SecaoPreguicosa.vue). O cruzamento com
 * as listas é no aparelho (utils/saindoDoStreaming.js). Sem nada saindo, a faixa nem aparece.
 * Com "Meus streamings" marcados, só os serviços da pessoa (utils/saindoDoStreaming.js).
 * O índice é montado toda segunda pelo servidor (functions/saindoDoStreaming.js).
 */
import { computed, onMounted, shallowRef } from 'vue'
import FaixaTitulos from './FaixaTitulos.vue'
import { carregarSaindoDoStreaming } from '@/repositorios/indices'
import { useHistoricoStore } from '@/stores/historico'
import { useConfigStore } from '@/stores/config'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { useCenasDaLista } from '@/composables/useCenasDaLista'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { MAX_SAINDO, guardadosSemRepetir, infoDaSaida, saidasDosGuardados, seloDaSaida, soNosMeusStreamings } from '@/utils/saindoDoStreaming'

const config = useConfigStore()
const historico = useHistoricoStore()
const listas = useListasStore()
const ui = useUiStore()
const indice = shallowRef(null)

const guardados = computed(() => guardadosSemRepetir(listas.queroVer, ...listas.listas.map((l) => l.itens || [])))

onMounted(async () => {
  if (!guardados.value.length) return
  try { indice.value = await carregarSaindoDoStreaming() } catch { indice.value = null }
})

const saidas = computed(() => soNosMeusStreamings(indice.value?.itens, config.filtros.streamingSelecionados))
const saindo = computed(() => saidasDosGuardados(saidas.value, guardados.value)
  .filter((m) => !historico.jaAssistiu(m.chave))
  .slice(0, MAX_SAINDO))

/* itens antigos das listas foram guardados sem cena: o composable completa (só no formato "cena") */
const comCena = useCenasDaLista(() => saindo.value)

const { formato, itens } = useFaixaMidias(
  () => comCena.value,
  (m) => ({ selo: seloDaSaida(m.dias, m.ultimoDia), seloClasse: 'alerta', info: infoDaSaida(m.saidas) }),
)
</script>

<template>
  <FaixaTitulos
    id="saindo-streaming"
    secao-inicio="saindo"
    titulo="Saindo do streaming"
    icone="◷"
    :itens="itens"
    :formato="formato"
    rotulo="Títulos das suas listas que saem do catálogo em breve"
    :minimo="1"
    @abrir="ui.abrirDetalhes"
  />
</template>
