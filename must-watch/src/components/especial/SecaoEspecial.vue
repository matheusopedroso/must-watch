<script setup>
/*
 * Uma seção da página especial (utils/especiais.js):
 *   titulos  a faixa: os escolhidos no Admin primeiro (nada vai à rede) e, completando, os da parte
 *            automática (o discover do TMDB, services/especiais.js, em cache). "Só dublados" filtra
 *            a automática pelo índice de obras com dublagem (1 leitura por dia, a mesma do app);
 *            os que o admin tirou da automática (regra.excluir) não entram
 *   vozes    os retratos dos dubladores; tocar abre a página da pessoa
 * Some sozinha quando não há títulos suficientes.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useUiStore } from '@/stores/ui'
import { MAXIMO_DA_SECAO, carregarSecaoDaRegra } from '@/services/especiais'
import { juntarDaSecao, regraTemFiltro } from '@/utils/especiais'

const props = defineProps({
  secao: { type: Object, required: true },
  formato: { type: String, default: 'poster' }, // Pôster | Cena da página (PaginaEspecial.vue)
})
const ui = useUiStore()
const router = useRouter()
const { dubladas, carregar: carregarDubladas, tem: temDublagem } = useObrasDubladas()

const comRegra = computed(() => props.secao.tipo !== 'vozes' && regraTemFiltro(props.secao.regra))
const daRegra = ref([])
const carregando = ref(comRegra.value)
async function carregar() {
  if (!comRegra.value) { daRegra.value = []; carregando.value = false; return }
  carregando.value = true
  try {
    daRegra.value = await carregarSecaoDaRegra(props.secao.regra)
  } catch {
    daRegra.value = []
  }
  carregando.value = false
}
onMounted(carregar)
watch(() => JSON.stringify(props.secao.regra || null), (agora, antes) => { if (agora !== antes) carregar() })

const soDublados = computed(() => comRegra.value && Boolean(props.secao.regra?.soDublados))
watch(soDublados, (sim) => { if (sim) carregarDubladas() }, { immediate: true })

// os escolhidos primeiro; a automática completa (com "só dublados", depois do índice chegar)
const automaticos = computed(() => {
  if (!soDublados.value) return daRegra.value
  return dubladas.value ? daRegra.value.filter(temDublagem) : []
})
const midias = computed(() => juntarDaSecao(props.secao.titulos || [], automaticos.value, MAXIMO_DA_SECAO, props.secao.regra?.excluir || []))
const esperando = computed(() => carregando.value || (soDublados.value && !dubladas.value))
const { formato: formatoDaFaixa, itens } = useFaixaMidias(() => midias.value, (m) => ({ info: m.ano || '' }), { formato: () => props.formato })

const idHtml = computed(() => `especial-${props.secao.id}`)
const vozes = computed(() => props.secao.vozes || [])
</script>

<template>
  <section v-if="secao.tipo === 'vozes'" class="m-b-xl" :aria-labelledby="`${idHtml}-titulo`">
    <CabecalhoSecao :id="idHtml" :titulo="secao.titulo" :setas="false">
      <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="microfone" /></span></template>
    </CabecalhoSecao>
    <TrilhoComSetas largura="168px" largura-movel="124px" espaco="16px" espaco-movel="8px" :rotulo="secao.titulo">
      <RetratoVoz
        v-for="v in vozes"
        :key="v.id"
        :title="`Abrir a página de ${v.nome}`"
        :nome="v.nome"
        :foto="v.foto || ''"
        :resumo="v.resumo || ''"
        selo=""
        @click="router.push({ name: 'ator', params: { id: v.id } })"
      />
    </TrilhoComSetas>
  </section>

  <FaixaTitulos
    v-else
    :id="idHtml"
    :titulo="secao.titulo"
    :itens="itens"
    :formato="formatoDaFaixa"
    :carregando="esperando"
    @abrir="ui.abrirDetalhes"
  />
</template>
