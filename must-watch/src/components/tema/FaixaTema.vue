<script setup>
/*
 * Início: a faixa do tema do momento (utils/temas.js), num painel com as cores e a figura do tema.
 *   Halloween  "Terror para o Halloween" — os dublados primeiro, para quem tem o foco na dublagem
 *   Natal      "Especiais de Natal"
 *   Oscar      "Indicados ao Oscar 2027" (ou os vencedores, depois da cerimônia), com o link para
 *              as categorias na tela Indicados
 * Só aparece com um tema valendo (config.temaAplicado) e não entra em Ajustes → Seções da Início:
 * some sozinha quando o tema acaba. A HomeView a põe logo depois das Sugestões
 * (utils/secoesInicio.js → comFaixaDoTema), dentro de um SecaoPreguicosa.
 * O link do cabeçalho: o especial do tema (Admin → Especiais; o mapa vem no indices/tema que o app
 * já lê), senão o do services/faixaTema.js (o bolão no Oscar, "Ver tudo").
 * Custo: o de services/faixaTema.js (TMDB ou o JSON da edição, em cache). Nenhuma leitura no Firestore.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import FiguraTema from './FiguraTema.vue'
import { carregarFaixaDoTema } from '@/services/faixaTema'
import { useConfigStore } from '@/stores/config'
import { useTemaStore } from '@/stores/tema'
import { useUiStore } from '@/stores/ui'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { focoValido } from '@/utils/foco'
import { dubladosPrimeiro, infoDoOscar, seloDoOscar } from '@/utils/faixaTema'
import { especialDoTema } from '@/utils/especiais'

const config = useConfigStore()
const temaStore = useTemaStore()
const ui = useUiStore()
const { dubladas, carregar: carregarDubladas, tem: temDublagem } = useObrasDubladas()

const tema = computed(() => config.temaAplicado)
const dados = ref(null)
const carregando = ref(true)

async function carregar() {
  carregando.value = true
  try {
    dados.value = await carregarFaixaDoTema(tema.value)
  } catch {
    dados.value = null
  }
  carregando.value = false
}
onMounted(carregar)
watch(() => tema.value?.id, (id, antes) => { if (id && id !== antes) carregar() })

// o índice de dublados (1 leitura por dia) só para quem escolheu o foco na dublagem
const comFocoNaDublagem = computed(() => focoValido(config.foco) === 'dublagem')
watch(comFocoNaDublagem, (sim) => { if (sim) carregarDubladas() }, { immediate: true })
const dublado = computed(() => (comFocoNaDublagem.value && dubladas.value ? temDublagem : null))

const ehOscar = computed(() => tema.value?.id === 'oscar')
const { formato, itens } = useFaixaMidias(
  () => dubladosPrimeiro(dados.value?.midias || [], dublado.value),
  (m) => (ehOscar.value
    ? { ...seloDoOscar(m), info: infoDoOscar(m) }
    : { info: [m.ano, dublado.value?.(m) ? 'dublado' : ''].filter(Boolean).join(' · ') }),
)
// o especial do tema vence o link da faixa (o bolão continua na página do especial, se o admin pôs)
const link = computed(() => {
  const slug = especialDoTema(temaStore.ajuste, tema.value?.id)
  return slug ? { to: `/especial/${slug}`, texto: 'Ver o especial' } : dados.value?.link || null
})
const aparece = computed(() => tema.value && (carregando.value || itens.value.length >= 3))
</script>

<template>
  <div v-if="aparece" class="faixa-tema position-relative overflow-hidden radius-default p-default m-b-md">
    <span class="faixa-tema-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
    <FaixaTitulos
      id="faixa-tema"
      :titulo="carregando ? '' : dados?.titulo"
      :itens="itens"
      :formato="formato"
      :carregando="carregando"
      :rotulo="dados?.rotulo || tema.nome"
      @abrir="ui.abrirDetalhes"
    >
      <template #icone>
        <span class="cabecalho-secao-icone com-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
      </template>
      <template v-if="link && !carregando" #acao>
        <RouterLink class="cabecalho-secao-link" :to="link.to">{{ link.texto }}</RouterLink>
      </template>
    </FaixaTitulos>
  </div>
</template>

<style scoped>
/* o painel: a borda e o brilho na cor do tema (o --gold do tema e a segunda luz do fundo) */
.faixa-tema {
  isolation: isolate;
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  background:
    radial-gradient(90% 120% at 100% 0%, rgba(var(--luz-2-rgb, var(--gold-rgb)), 0.18), transparent 64%),
    linear-gradient(140deg, rgba(var(--gold-rgb), 0.1), rgba(var(--ink-2-rgb), 0.6) 56%);
}
.faixa-tema > .faixa { margin-bottom: 0; }
/* a figura grande, apagada, no alto, antes das setas (no celular, sem setas, no canto) */
.faixa-tema-figura {
  position: absolute; top: -32px; right: 104px; z-index: -1;
  width: 136px; height: 136px; color: var(--gold); opacity: 0.14; transform: rotate(12deg); pointer-events: none;
}
@media (max-width: 560px) {
  .faixa-tema { padding-inline: 8px; }
  .faixa-tema-figura { right: -16px; width: 96px; height: 96px; }
}
</style>
