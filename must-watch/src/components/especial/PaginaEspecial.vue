<script setup>
/*
 * O corpo de uma página especial (utils/especiais.js): o banner, o texto de abertura, a contagem
 * regressiva, a chamada do bolão, o título em destaque (DestaqueEspecial.vue) e as seções. Quem usa:
 *   views/EspecialView.vue                       a página de verdade (/especial/:slug)
 *   components/admin/especiais/EditorEspecial.vue  a aba "Visualizar" do editor (`previa`: sem o
 *                                                  voltar e o compartilhar, e o banner sem subir
 *                                                  por baixo do menu)
 * No banner, três ícones redondos do mesmo tamanho (.botao-icone grande): a Roleta, que sorteia um
 * dos títulos à vista (com os filtros), como nas listas; a imagem para postar (utils/cartaoEspecial.js,
 * o desenho do cartão da lista) e o compartilhar, na cor de destaque.
 * O banner alterna as cenas dos títulos da página (HeroPagina.vue → `cenas`), e a página inteira
 * leva o tom da cena da vez (AmbienteCena.vue), a transição do banner para o resto.
 * A barra de filtros (FiltrosEspecial.vue: status, dublagem, streaming e a ordem, na URL) e o
 * Pôster | Cena valem para todas as seções de títulos; a escolha do formato fica na conta,
 * como a das outras telas com o seletor (useFormatoDaTela('especial')).
 * As cores são as do tema escolhido, só aqui (as variáveis do destaque no próprio bloco e a
 * .destaque-local, que recalcula as que derivam delas).
 */
import { computed, defineAsyncComponent, provide, ref } from 'vue'
import HeroPagina from '@/components/HeroPagina.vue'
import AmbienteCena from '@/components/AmbienteCena.vue'
import IconeApp from '@/components/IconeApp.vue'
import FiguraTema from '@/components/tema/FiguraTema.vue'
import ChamadaBolao from '@/components/bolao/ChamadaBolao.vue'
import ContagemEspecial from './ContagemEspecial.vue'
import DestaqueEspecial from './DestaqueEspecial.vue'
import SecaoEspecial from './SecaoEspecial.vue'
import FiltrosEspecial from './FiltrosEspecial.vue'
import { CHAVE_FILTROS, useFiltrosDoEspecial } from '@/composables/useFiltrosDoEspecial'
import { useFormatoDaTela } from '@/composables/useFormatoDaTela'
import { useContaStore } from '@/stores/conta'
import { useAutomaticosDoEspecial } from '@/composables/useAutomaticosDoEspecial'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useCartaoEspecial } from '@/composables/useCartaoLista'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import { cenasDoEspecial, estiloDoTema, fundoDoEspecial, progressoDoEspecial, secaoTemConteudo, situacaoDoEspecial, titulosDoEspecial } from '@/utils/especiais'
import { diaMesHora } from '@/utils/datas'
import { plural } from '@/utils/numeros'
import { situacaoDoBolao } from '@/utils/bolao'
import { anoDoOscar, temaPorId } from '@/utils/temas'

const MAX_CENAS = 8

const props = defineProps({
  especial: { type: Object, required: true },
  previa: { type: Boolean, default: false },
})
const emit = defineEmits(['voltar', 'compartilhar'])
const conta = useContaStore()

const tema = computed(() => temaPorId(props.especial.tema))
const estilo = computed(() => estiloDoTema(props.especial.tema))
const fundo = computed(() => fundoDoEspecial(props.especial))
const secoes = computed(() => (props.especial.secoes || []).filter(secaoTemConteudo))
// o banner alterna as cenas da página: a escolhida primeiro, depois as dos títulos (os à mão e os
// da automática, que as seções já pediram ao TMDB). Na prévia do Admin, fica parado na escolhida
const { automaticos, porSecao } = useAutomaticosDoEspecial(() => (props.previa ? [] : props.especial.secoes))
const cenas = computed(() => (props.previa ? [] : [...new Set([
  fundo.value,
  ...cenasDoEspecial(props.especial.secoes || [], automaticos.value).map((c) => c.fundo),
].filter(Boolean))].slice(0, MAX_CENAS)))
// o seu progresso: quantos dos títulos da página você já viu (o histórico do aparelho, nada de rede)
const historico = useHistoricoStore()
// (as seções com "só dublados" contam só os dublados, como mostram: o índice é o mesmo que elas leem)
const { dubladas, tem: temDublagem } = useObrasDubladas()
const titulosDaPagina = computed(() => titulosDoEspecial(secoes.value, porSecao.value, dubladas.value ? temDublagem : null))
const progresso = computed(() => progressoDoEspecial(titulosDaPagina.value, historico.jaAssistiu))

// os filtros e a ordem (na URL): cada seção aplica nos seus títulos
const filtros = useFiltrosDoEspecial(() => titulosDaPagina.value)
provide(CHAVE_FILTROS, filtros)
const visiveisNaPagina = computed(() => filtros.aplicar(titulosDaPagina.value))
const semNadaFiltrado = computed(() => filtros.algumFiltro.value && !filtros.esperando.value
  && titulosDaPagina.value.length > 0 && !visiveisNaPagina.value.length)

// a imagem para postar (o desenho do cartão da lista e da coleção): só baixa no primeiro clique
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))
const cartao = useCartaoEspecial(() => ({ especial: props.especial, titulos: titulosDaPagina.value, progresso: progresso.value }))

// a Roleta (components/ModalRoleta.vue): o código só baixa quando alguém gira
const ModalRoleta = defineAsyncComponent(() => import('@/components/ModalRoleta.vue'))
const roletaAberta = ref(false)
const roletaMontada = ref(false)
function abrirRoleta() {
  roletaMontada.value = true
  roletaAberta.value = true
}
const dicaProgresso = computed(() => {
  const { total, vistos } = progresso.value
  return vistos >= total ? 'Você viu todos os títulos do especial' : `Faltam ${plural(total - vistos, 'título', 'títulos')}`
})

// a página inteira leva o tom da cena da vez (como a do título e a da coleção)
const cenaDaVez = ref(null)
const paragrafos = computed(() => String(props.especial.texto || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean))
const formato = useFormatoDaTela('especial')
const comTitulos = computed(() => secoes.value.some((s) => s.tipo !== 'vozes'))
const anoBolao = anoDoOscar()
const bolao = computed(() => (props.especial.bolao ? situacaoDoBolao(anoBolao) : null))
// o rascunho e o agendado (antes da hora) só o admin abre: o aviso para não divulgar antes da hora
const rotulo = computed(() => ({
  rascunho: 'Rascunho · só o admin vê',
  agendado: `Agendado para ${diaMesHora(props.especial.publicarEm)} · até lá, só o admin vê`,
  'no-ar': 'Especial Must Watch',
})[situacaoDoEspecial(props.especial)])
</script>

<template>
  <div class="pagina-especial" :class="{ 'destaque-local': tema, 'em-previa': previa }" :style="estilo">
    <AmbienteCena v-if="!previa" :cena="cenaDaVez" />
    <HeroPagina :cena="fundo" :cenas="cenas" @cena="cenaDaVez = $event">
      <button v-if="!previa" class="banner-pagina-voltar d-inline-flex align-center gap-sx p-0" type="button" @click="emit('voltar')">
        <IconeApp nome="seta-esquerda" />Voltar
      </button>
      <span class="banner-pagina-rotulo d-inline-flex align-center gap-sx">
        <span v-if="tema" class="rotulo-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
        {{ rotulo }}
      </span>
      <h1 class="banner-pagina-nome m-0">{{ especial.titulo || 'Sem título' }}</h1>
      <p v-if="especial.subtitulo" class="subtitulo m-0">{{ especial.subtitulo }}</p>
      <!-- o seu progresso (a mesma barra da série e da coleção); some enquanto você não viu nenhum -->
      <ProgressoBanner
        v-if="!previa && progresso.vistos"
        class="progresso-especial"
        :vistos="progresso.vistos"
        :total="progresso.total"
        :pct="progresso.pct"
        :pct-animado="progresso.pct"
        :dica="dicaProgresso"
        rotulo="Seu progresso no especial"
        unidade="títulos"
        completo="Viu todos ✓"
      />
      <template #acoes>
        <!-- só ícones, do mesmo tamanho (o nome no aria-label e na dica do mouse) -->
        <!-- sorteia entre os títulos à vista (com os filtros da página): a Roleta das listas -->
        <button v-if="!previa && visiveisNaPagina.length > 1" class="botao-icone grande vidro" type="button" aria-label="Roleta: sortear um título" title="Roleta: sortear um título" @click="abrirRoleta">
          <IconeApp nome="roleta" />
        </button>
        <button v-if="!previa && cartao.pode.value" class="botao-icone grande vidro" type="button" aria-label="Imagem para postar" title="Imagem para postar" @click="cartao.abrir()">
          <IconeApp nome="imagem" />
        </button>
        <button class="botao-icone grande principal" type="button" :disabled="previa" aria-label="Compartilhar" title="Compartilhar" @click="emit('compartilhar')">
          <IconeApp nome="compartilhar" />
        </button>
      </template>
    </HeroPagina>

    <div class="largura-conteudo">
      <div v-if="paragrafos.length" class="abertura d-grid gap-default m-b-xl">
        <p v-for="(p, i) in paragrafos" :key="i" class="m-0">{{ p }}</p>
      </div>
      <ContagemEspecial v-if="especial.contagem?.ate" :rotulo="especial.contagem.rotulo" :ate="especial.contagem.ate" :hoje="especial.contagem.hoje || ''" :titulo="especial.emDestaque" />
      <ChamadaBolao v-if="bolao && (previa || conta.acesso || bolao !== 'fechado')" :ano="anoBolao" :situacao="bolao" />
      <DestaqueEspecial v-if="especial.emDestaque" :item="especial.emDestaque" />
    </div>

    <!-- os filtros (status, dublagem, streaming), o Pôster | Cena e a ordem: valem para todas as
         seções de títulos. A barra já tem a largura do conteúdo, por isso fica fora do bloco -->
    <ModalCartaoCompartilhar
      v-if="cartao.jaAbriu.value"
      :aberto="cartao.aberto.value"
      :dados="cartao.dados.value"
      :gerador="cartao.gerar"
      :nome-do-arquivo="nomeDeArquivo('especial', especial.titulo)"
      descricao="O especial, quanto você já viu e os primeiros pôsteres — numa imagem para postar."
      @fechar="cartao.aberto.value = false"
    />
    <ModalRoleta v-if="roletaMontada" :aberto="roletaAberta" :itens="visiveisNaPagina" :nome="especial.titulo" @fechar="roletaAberta = false" />
    <FiltrosEspecial v-if="comTitulos" v-model:formato="formato" :titulo="especial.titulo" />
    <div class="largura-conteudo">
      <p v-if="semNadaFiltrado" class="sem-resultado txt-color-muted txt-align-center m-b-xl">
        Nenhum título da página com esses filtros.
        <button class="btn-secundario pequeno" type="button" @click="filtros.limpar()">Limpar filtros</button>
      </p>
      <SecaoEspecial v-for="s in secoes" :key="s.id" :secao="s" :formato="formato" :aplicar="filtros.aplicar" :titulos-da-pagina="titulosDaPagina" :filtrando="filtros.algumFiltro.value" :esperando-filtro="filtros.esperando.value" />
    </div>
  </div>
</template>

<style scoped>
/* o voltar, o rótulo e o nome do banner: _banner-pagina.scss */
.rotulo-figura { width: 24px; height: 24px; }
.progresso-especial { max-width: 480px; }
.sem-resultado { display: grid; justify-items: center; gap: 16px; }
.subtitulo { max-width: 640px; color: var(--cream); font-size: 1.125rem; line-height: 1.5; }
.abertura { max-width: 760px; color: var(--cream); font-size: 1rem; line-height: 1.7; }
/* a prévia do Admin: o banner não sobe por baixo do menu (no admin não há menu flutuante) */
.pagina-especial.em-previa { --topo-pagina: 0px; overflow: hidden; padding-bottom: 8px; }
</style>
