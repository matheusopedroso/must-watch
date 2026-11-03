<script setup>
/*
 * Uma seção da página especial (utils/especiais.js):
 *   regra   a faixa de títulos do discover do TMDB (services/especiais.js, em cache); "só dublados"
 *           filtra pelo índice de obras com dublagem (1 leitura por dia, a mesma do resto do app)
 *   manual  a faixa com os títulos escolhidos no Admin, na ordem de lá (nada vai à rede)
 *   vozes   os retratos dos dubladores; tocar abre a página da pessoa
 * Some sozinha quando a regra não acha títulos suficientes.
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

const props = defineProps({
  secao: { type: Object, required: true },
})
const ui = useUiStore()
const router = useRouter()
const { dubladas, carregar: carregarDubladas, tem: temDublagem } = useObrasDubladas()

const daRegra = ref([])
const carregando = ref(props.secao.tipo === 'regra')
async function carregar() {
  if (props.secao.tipo !== 'regra') return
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

const soDublados = computed(() => props.secao.tipo === 'regra' && Boolean(props.secao.regra?.soDublados))
watch(soDublados, (sim) => { if (sim) carregarDubladas() }, { immediate: true })

const midias = computed(() => {
  if (props.secao.tipo === 'manual') return props.secao.titulos || []
  if (!soDublados.value) return daRegra.value.slice(0, MAXIMO_DA_SECAO)
  if (!dubladas.value) return []
  return daRegra.value.filter(temDublagem).slice(0, MAXIMO_DA_SECAO)
})
const esperando = computed(() => carregando.value || (soDublados.value && !dubladas.value))
const { formato, itens } = useFaixaMidias(() => midias.value, (m) => ({ info: m.ano || '' }))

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
    :formato="formato"
    :carregando="esperando"
    @abrir="ui.abrirDetalhes"
  />
</template>
