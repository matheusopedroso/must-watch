<script setup>
import { usePulo, vibrar } from '@/composables/useFeedback'
/*
 * "Acompanhar" (sininho): o título entra em "Suas estreias" (Início) com a data de lançamento ou do
 * próximo episódio, mesmo antes de sair. Precisa de conta Google.
 *   Série com temporada ainda por vir (`temporadas`, de temporadasParaAcompanhar): tocar abre a escolha
 *     — a série inteira (todo episódio novo) ou só aquela temporada (a data do 1º episódio, se confirmada).
 *   `temporada` (página da temporada): acompanha só ela, direto.
 * estilo: 'redondo' (no pôster, como o coração) | 'acao' (linha de ações, com rótulo)
 */
import { computed, ref } from 'vue'
import AcaoIcone from './AcaoIcone.vue'
import ModalAcoes from './ModalAcoes.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { rotuloEstreia } from '@/utils/midia'

defineOptions({ inheritAttrs: false }) // a classe de quem usa vai no botão (o modal é outro nó)
const props = defineProps({
  midia: { type: Object, required: true },
  grande: { type: Boolean, default: false },
  estilo: { type: String, default: 'redondo' },
  temporadas: { type: Array, default: () => [] }, // [{ numero, nome, estreia, confirmada }]
  temporada: { type: Number, default: null },     // acompanhar só esta (página da temporada)
})
const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()

const ehSerie = computed(() => props.midia.tipo === 'serie')
const ligado = computed(() => {
  if (props.temporada) return acompanhamento.estaAcompanhandoTemporada(props.midia.id, props.temporada)
  return ehSerie.value ? acompanhamento.acompanhaAlgoDaSerie(props.midia.id) : acompanhamento.estaAcompanhando(props.midia.chave)
})
const pulou = usePulo(ligado, 500)
const rotulo = computed(() => (ligado.value ? 'Acompanhando' : 'Acompanhar'))

/* escolha série inteira × temporada */
const escolhendo = ref(false)
const seriePorInteiro = computed(() => acompanhamento.estaAcompanhando(props.midia.chave))
const quando = (t) => (t.confirmada ? `Estreia ${rotuloEstreia(t.estreia)}` : 'Data do 1º episódio ainda não confirmada')
const opcoes = computed(() => [
  {
    id: 'serie', icone: seriePorInteiro.value ? 'visto' : 'sino',
    rotulo: seriePorInteiro.value ? 'Série inteira ✓ — deixar de acompanhar' : 'A série inteira',
    descricao: 'Todo episódio novo aparece em “Suas estreias”',
  },
  ...props.temporadas.map((t) => {
    const ativa = acompanhamento.estaAcompanhandoTemporada(props.midia.id, t.numero)
    return {
      id: `t${t.numero}`, icone: ativa ? 'visto' : 'sino',
      rotulo: ativa ? `${t.nome} ✓ — deixar de acompanhar` : `Só a ${t.nome}`,
      descricao: quando(t),
    }
  }),
])

function avisar(seguindo, oque) {
  ui.avisar(seguindo ? `Acompanhando ${oque} ✓ — aparece em “Suas estreias”, na Início` : `Deixou de acompanhar ${oque}`)
}
async function clicar() {
  if (!(await ui.exigirLogin('lista', () => clicar()))) return
  vibrar()
  if (props.temporada) {
    avisar(acompanhamento.alternarAcompanharTemporada(props.midia, props.temporada), `a temporada ${props.temporada}`)
    return
  }
  if (ehSerie.value && props.temporadas.length) { escolhendo.value = true; return }
  avisar(acompanhamento.alternarAcompanhar(props.midia), ehSerie.value ? 'a série' : 'o filme')
}
function escolher(id) {
  if (id === 'serie') avisar(acompanhamento.alternarAcompanhar(props.midia), 'a série inteira')
  else {
    const n = Number(id.slice(1))
    avisar(acompanhamento.alternarAcompanharTemporada(props.midia, n), `a temporada ${n}`)
  }
}
const dica = computed(() => (ligado.value ? 'Acompanhando — tocar para mudar' : 'Acompanhar: avisar em “Suas estreias”, na Início'))
</script>

<template>
  <AcaoIcone v-if="estilo === 'acao'" v-bind="$attrs" :rotulo="rotulo" :ativa="ligado" :titulo="dica" @click="clicar">
    <svg viewBox="0 0 24 24"><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
  </AcaoIcone>
  <button
    v-else
    v-bind="$attrs"
    class="botao-redondo"
    :class="{ on: ligado, grande, pulou }"
    :aria-pressed="ligado"
    :aria-label="dica"
    :title="dica"
    @click.stop="clicar"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  </button>
  <ModalAcoes
    :aberto="escolhendo"
    :titulo="`Acompanhar ${midia.titulo}`"
    subtitulo="O que você quer ver em “Suas estreias”?"
    :opcoes="opcoes"
    @escolher="escolher"
    @fechar="escolhendo = false"
  />
</template>

<style scoped>
.on svg path { stroke: var(--gold); }
.on svg path:first-child { fill: var(--gold); }
</style>
