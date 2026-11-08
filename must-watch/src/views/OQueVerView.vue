<script setup>
/*
 * O que ver: para quem quer assistir algo e não tem um nome em mente nem indicação. A tela abre
 * com as perguntas (components/oQueVer/ModalPerguntas.vue); respondidas, monta as seções:
 * Indicações, Porque você viu…, Parecidos com… e Do seu Quero ver. As respostas ficam guardadas
 * no aparelho e voltam marcadas. Pôster | Cena no topo (SeletorFormato), como as outras telas de títulos. Quem consulta: composables/useOQueVer.js; as regras:
 * utils/oQueVer.js.
 */
import BarraFiltros from '@/components/BarraFiltros.vue'
import { computed, onMounted, ref } from 'vue'
import TopoPagina from '@/components/TopoPagina.vue'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalPerguntas from '@/components/oQueVer/ModalPerguntas.vue'
import SeletorFormato from '@/components/SeletorFormato.vue'
import { useFormatoDaTela } from '@/composables/useFormatoDaTela'
import { useOQueVer } from '@/composables/useOQueVer'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { infoDoTitulo } from '@/utils/aparencia'
import { resumoDasRespostas } from '@/utils/oQueVer'

const ui = useUiStore()
const config = useConfigStore()
const { respostas, secoes, sementes, carregando, erro, vazio, carregar, responder } = useOQueVer()

const perguntando = ref(false)
const respondido = ref(false)

/* toda vez que a tela abre, as perguntas (com as últimas respostas já marcadas) */
onMounted(() => { perguntando.value = true })

function ver(novas) {
  perguntando.value = false
  respondido.value = true
  responder(novas)
}
/* fechou sem responder na primeira vez: mostra com as respostas de antes (ou "qualquer") */
function fechar() {
  perguntando.value = false
  if (!respondido.value) { respondido.value = true; carregar() }
}

// Pôster | Cena (SeletorFormato no topo): vale para todas as seções; a escolha fica na conta
const formato = useFormatoDaTela('o-que-ver')
const info = (m) => ({ info: infoDoTitulo(m, config.aparencia) })
const faixa = (lista) => useFaixaMidias(lista, info, { formato: () => formato.value })
const indicacoes = faixa(() => secoes.indicacoes)
const porque = faixa(() => secoes.porque)
const parecido = faixa(() => secoes.parecido)
const queroVer = faixa(() => secoes.queroVer)

const resumo = computed(() => resumoDasRespostas(respostas.value))
</script>

<template>
  <TopoPagina titulo="O que ver" :resumo="resumo" descricao="Sem um nome em mente? Diga o que está a fim de ver e a gente sugere." />

  <!-- a barra das telas de lista (Dubladores, uma lista aberta): as respostas à esquerda, o formato
       dos cartões à direita — antes os dois ficavam soltos no meio do topo -->
  <BarraFiltros>
    <button type="button" class="btn-secundario medio d-inline-flex align-center gap-sx" @click="perguntando = true">
      <IconeApp nome="filtro" />Mudar respostas
    </button>
    <template #direita><SeletorFormato v-model="formato" /></template>
  </BarraFiltros>

  <div v-if="respondido" class="o-que-ver largura-conteudo d-grid gap-md">
    <EstadoVazio
      v-if="erro"
      titulo="Não deu para buscar agora"
      texto="Confira a conexão e tente de novo."
    >
      <button type="button" class="btn-principal medio" @click="carregar">Tentar de novo</button>
    </EstadoVazio>
    <EstadoVazio
      v-else-if="vazio"
      titulo="Nada com essas respostas"
      texto="Tente outra época ou menos gêneros — combinações muito fechadas às vezes não têm nada."
    >
      <button type="button" class="btn-principal medio" @click="perguntando = true">Mudar respostas</button>
    </EstadoVazio>

    <template v-else>
      <FaixaTitulos
        id="o-que-ver-indicacoes"
        titulo="Indicações"
        icone="✦"
        :itens="indicacoes.itens.value"
        :formato="indicacoes.formato.value"
        :carregando="carregando && !secoes.indicacoes.length"
        :minimo="1"
        rotulo="Bem avaliados com o que você escolheu"
        @abrir="ui.abrirDetalhes"
      />
      <FaixaTitulos
        v-if="sementes.porque"
        id="o-que-ver-porque"
        :titulo="`Porque você viu ${sementes.porque.titulo}`"
        icone="↺"
        :itens="porque.itens.value"
        :formato="porque.formato.value"
        :carregando="carregando && !secoes.porque.length"
        :minimo="3"
        :rotulo="`Recomendações a partir de ${sementes.porque.titulo}`"
        @abrir="ui.abrirDetalhes"
      />
      <FaixaTitulos
        v-if="sementes.parecido"
        id="o-que-ver-parecido"
        :titulo="`Parecidos com ${sementes.parecido.titulo}`"
        icone="≈"
        :itens="parecido.itens.value"
        :formato="parecido.formato.value"
        :carregando="carregando && !secoes.parecido.length"
        :minimo="3"
        :rotulo="`Títulos parecidos com ${sementes.parecido.titulo}`"
        @abrir="ui.abrirDetalhes"
      />
      <FaixaTitulos
        id="o-que-ver-quero-ver"
        titulo="Do seu Quero ver"
        icone="♡"
        :itens="queroVer.itens.value"
        :formato="queroVer.formato.value"
        :minimo="1"
        rotulo="O que você já guardou e combina com as respostas"
        @abrir="ui.abrirDetalhes"
      />
    </template>
  </div>

  <ModalPerguntas :aberto="perguntando" :respostas="respostas" @fechar="fechar" @responder="ver" />
</template>

<style scoped>
.o-que-ver { grid-template-columns: minmax(0, 1fr); padding-block: 24px 48px; }
</style>
