<script setup>
/*
 * Uma seção da página especial (utils/especiais.js):
 *   titulos  a faixa: os escolhidos no Admin primeiro (nada vai à rede) e, completando, os da parte
 *            automática (o discover do TMDB, services/especiais.js, em cache). "Só dublados" filtra
 *            a automática pelo índice de obras com dublagem (1 leitura por dia, a mesma do app);
 *            os que o admin tirou da automática (regra.excluir) não entram
 *            Sem título, a seção é uma grade com todos (GradeMidias, como a página da coleção); com
 *            título, uma faixa. As duas no Pôster | Cena da página
 *   vozes    os retratos dos dubladores; tocar abre a página da pessoa
 * Some sozinha quando não há títulos suficientes.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useCenasDaLista } from '@/composables/useCenasDaLista'
import { useUiStore } from '@/stores/ui'
import { MAXIMO_DA_SECAO, carregarSecaoDaRegra } from '@/services/especiais'
import { juntarDaSecao, regraTemFiltro, secaoEmGrade, tituloDaSecao } from '@/utils/especiais'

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
// a faixa mostra até 20; a grade (seção sem título, a página que é uma lista), tudo o que a regra trouxe
const emGrade = computed(() => secaoEmGrade(props.secao))
const midias = computed(() => juntarDaSecao(props.secao.titulos || [], automaticos.value, emGrade.value ? MAXIMO_DA_SECAO * 2 : MAXIMO_DA_SECAO, props.secao.regra?.excluir || []))
// na grade em cena, quem foi guardado sem cena ganha a do TMDB (só nesse formato)
const gradeComCena = useCenasDaLista(() => (emGrade.value ? midias.value : []), { formato: () => props.formato })
const titulo = computed(() => tituloDaSecao(props.secao))
const esperando = computed(() => carregando.value || (soDublados.value && !dubladas.value))
const { formato: formatoDaFaixa, itens } = useFaixaMidias(() => midias.value, (m) => ({ info: m.ano || '' }), { formato: () => props.formato })

const idHtml = computed(() => `especial-${props.secao.id}`)
const vozes = computed(() => props.secao.vozes || [])
</script>

<template>
  <section v-if="secao.tipo === 'vozes'" class="m-b-xl" :aria-labelledby="`${idHtml}-titulo`">
    <CabecalhoSecao :id="idHtml" :titulo="titulo" :setas="false">
      <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="microfone" /></span></template>
    </CabecalhoSecao>
    <TrilhoComSetas largura="168px" largura-movel="124px" espaco="16px" espaco-movel="8px" :rotulo="titulo">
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

  <section v-else-if="emGrade" class="m-b-xl" aria-label="Títulos">
    <GradeMidias :midias="esperando ? [] : gradeComCena" :esqueletos="esperando ? 12 : 0" :formato-escolhido="formato" :min-colunas="4" sem-margem />
  </section>

  <FaixaTitulos
    v-else
    :id="idHtml"
    :titulo="titulo"
    :itens="itens"
    :formato="formatoDaFaixa"
    :carregando="esperando"
    @abrir="ui.abrirDetalhes"
  />
</template>
