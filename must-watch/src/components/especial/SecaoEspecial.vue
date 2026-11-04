<script setup>
/*
 * Uma seção da página especial (utils/especiais.js):
 *   titulos  os escolhidos no Admin primeiro e a automática completando (composables/useTitulosDaSecao.js).
 *            Sem título, a seção é uma grade com todos (GradeMidias, como a página da coleção); com
 *            título, uma faixa. As duas no Pôster | Cena da página
 *   vozes    os retratos dos dubladores; tocar abre os personagens dele que estão na página
 *            (ModalVozObras, 1 leitura: dubladores/{id}, guardada na sessão); sem nenhum, a
 *            página da pessoa
 * Some sozinha quando não há títulos suficientes. Enquanto um filtro da página busca o que precisa
 * (o onde assistir do "Nos meus streamings", o índice do "Com dublagem"), mostra o esqueleto no
 * lugar dos títulos — sem isso a seção sumia e os títulos voltavam de repente.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalVozObras from '@/components/pessoa/ModalVozObras.vue'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useTitulosDaSecao } from '@/composables/useTitulosDaSecao'
import { useCenasDaLista } from '@/composables/useCenasDaLista'
import { useUiStore } from '@/stores/ui'
import { useStatusComMoldura } from '@/composables/useStatusComMoldura'
import { useFotosDasVozes } from '@/composables/useFotosDasVozes'
import { obrasDoDublador } from '@/services/especiais'
import { plural } from '@/utils/numeros'
import { maximoDaSecao, obrasNaPagina, secaoEmGrade, tituloDaSecao } from '@/utils/especiais'

const props = defineProps({
  secao: { type: Object, required: true },
  formato: { type: String, default: 'poster' }, // Pôster | Cena da página (PaginaEspecial.vue)
  aplicar: { type: Function, default: null }, // os filtros e a ordem da página (useFiltrosDoEspecial)
  titulosDaPagina: { type: Array, default: () => [] }, // as vozes: os personagens dele que estão aqui
  filtrando: { type: Boolean, default: false }, // algum filtro ligado: a faixa aparece até com 1 título
  esperandoFiltro: { type: Boolean, default: false }, // um filtro ainda buscando: o esqueleto no lugar dos títulos
})
const ui = useUiStore()
const router = useRouter()
// a faixa mostra até 20; a grade (seção sem título, a página que é uma lista), até 40
const emGrade = computed(() => secaoEmGrade(props.secao))
const { midias: daSecao, esperando: esperandoTitulos } = useTitulosDaSecao(() => props.secao, { maximo: () => maximoDaSecao(props.secao) })
const esperando = computed(() => esperandoTitulos.value || props.esperandoFiltro)
// os filtros e a ordem da página por cima dos títulos da seção
const midias = computed(() => (props.aplicar ? props.aplicar(daSecao.value) : daSecao.value))
// a moldura do status nos cartões da grade (a faixa já põe a dela): visto, vendo, guardado
const statusDaGrade = useStatusComMoldura(() => (emGrade.value ? midias.value : []))
// na grade em cena, quem foi guardado sem cena ganha a do TMDB (só nesse formato)
const gradeComCena = useCenasDaLista(() => (emGrade.value ? midias.value : []), { formato: () => props.formato })
const titulo = computed(() => tituloDaSecao(props.secao))
const { formato: formatoDaFaixa, itens } = useFaixaMidias(() => midias.value, (m) => ({ info: m.ano || '' }), { formato: () => props.formato })

const idHtml = computed(() => `especial-${props.secao.id}`)
const vozes = computed(() => props.secao.vozes || [])
// a foto que o app mostra (a enviada ou a da wiki contam): os dubladores locais não têm a do TMDB
const fotoDaVoz = useFotosDasVozes(() => vozes.value)

/* tocar num dublador: os personagens dele nesta página (sem nenhum, a página dele) */
const vozAberta = ref(null)
const abrindo = ref('')
async function abrirVoz(v) {
  if (abrindo.value) return
  abrindo.value = v.id
  try {
    const obras = obrasNaPagina(await obrasDoDublador(v.id), props.titulosDaPagina)
    if (obras.length) vozAberta.value = { id: v.id, nome: v.nome, foto: fotoDaVoz(v), obras }
    else router.push({ name: 'ator', params: { id: v.id } })
  } catch {
    router.push({ name: 'ator', params: { id: v.id } })
  } finally {
    abrindo.value = ''
  }
}
const subtituloDaVoz = computed(() => (vozAberta.value ? `Em ${plural(vozAberta.value.obras.length, 'título', 'títulos')} desta página` : ''))
function abrirObra(obra) {
  vozAberta.value = null
  ui.abrirDetalhes(obra)
}
function abrirPessoa(id) {
  vozAberta.value = null
  router.push({ name: 'ator', params: { id } })
}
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
        :title="`Os personagens de ${v.nome} nesta página`"
        :nome="v.nome"
        :foto="fotoDaVoz(v) || ''"
        :resumo="v.resumo || ''"
        selo=""
        :carregando="abrindo === v.id"
        @click="abrirVoz(v)"
      />
    </TrilhoComSetas>
    <ModalVozObras :voz="vozAberta" :subtitulo="subtituloDaVoz" @abrir-obra="abrirObra" @abrir-pessoa="abrirPessoa" @fechar="vozAberta = null" />
  </section>

  <!-- com os filtros da página tirando todos, a grade some (a página avisa) -->
  <section v-else-if="emGrade && (esperando || midias.length || !filtrando)" class="m-b-xl" aria-label="Títulos">
    <GradeMidias :midias="esperando ? [] : gradeComCena" :esqueletos="esperando ? 12 : 0" :formato-escolhido="formato" :status-de="statusDaGrade" :min-colunas="4" sem-margem />
  </section>

  <FaixaTitulos
    v-else
    :id="idHtml"
    :titulo="titulo"
    :itens="esperando ? [] : itens"
    :formato="formatoDaFaixa"
    :carregando="esperando"
    :minimo="filtrando ? 1 : 3"
    @abrir="ui.abrirDetalhes"
  />
</template>
