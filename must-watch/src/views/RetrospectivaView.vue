<script setup>
/*
 * Retrospectiva: o que a pessoa assistiu no mês ou no ano — números, destaques, as séries e
 * filmes do período e "a voz que mais te acompanhou" (o dublador que mais aparece neles).
 * Tudo sai do histórico no aparelho; a única leitura é a do índice de vozes, uma vez por dia.
 * Lógica em composables/useRetrospectiva.js; regras em utils/retrospectiva.js e utils/vozes.js.
 */
import { computed, defineAsyncComponent, ref } from 'vue'
import TopoPagina from '@/components/TopoPagina.vue'
import Abas from '@/components/Abas.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import NumerosDaRetrospectiva from '@/components/retrospectiva/NumerosDaRetrospectiva.vue'
import VozDaRetrospectiva from '@/components/retrospectiva/VozDaRetrospectiva.vue'
import DestaquesDaRetrospectiva from '@/components/retrospectiva/DestaquesDaRetrospectiva.vue'
import { useRetrospectiva } from '@/composables/useRetrospectiva'
import { useUiStore } from '@/stores/ui'
import { imagem } from '@/services/tmdb/imagens'
import { contar, faixaDeFilmes, faixaDeSeries, vazio } from '@/utils/retrospectiva'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import { temCartaoRetrospectiva } from '@/utils/cartaoRetrospectiva'

const ui = useUiStore()
const { id, periodos, periodo, resumo, topo, estadoVozes, dadosDoCartao } = useRetrospectiva()
const abasPeriodo = computed(() => periodos.value.map((p) => ({ id: p.id, rotulo: p.rotulo })))

/*
 * A imagem para postar: o modal e o desenho só são baixados no primeiro clique (o `v-if` pelo
 * "jaAbriu" é o que garante; e ele não volta a false, senão a animação de fechar morreria).
 */
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))
const jaAbriuCartao = ref(false)
const cartaoAberto = ref(false)
function abrirCartao() {
  jaAbriuCartao.value = true
  cartaoAberto.value = true
}
async function gerarCartao({ aoAndar }) {
  const { gerarCartaoRetrospectiva } = await import('@/services/cartaoRetrospectiva')
  const d = dadosDoCartao.value
  return gerarCartaoRetrospectiva(d, {
    posterUrls: d.posteres.map((p) => imagem(p, 'c')),
    vozUrl: d.voz?.foto ? imagem(d.voz.foto, 'm') : null,
    aoAndar,
  })
}

const ehAno = computed(() => periodo.value.id !== 'mes')
const series = computed(() => faixaDeSeries(resumo.value.series))
const filmes = computed(() => faixaDeFilmes(resumo.value.filmes))

/* "12 filmes (2 revisões) e 22 séries, com 310 episódios" */
const frase = computed(() => {
  const r = resumo.value
  const revistos = r.revisoes ? ` (${contar(r.revisoes, 'revisão', 'revisões')})` : ''
  const partes = [r.filmes.length && `${contar(r.filmes.length, 'filme', 'filmes')}${revistos}`, r.series.length && contar(r.series.length, 'série', 'séries')].filter(Boolean)
  const episodios = r.episodios ? `, com ${contar(r.episodios, 'episódio', 'episódios')}` : ''
  return `${partes.join(' e ')}${episodios}.`
})
</script>

<template>
  <!-- o banner com a arte do app (TopoPagina) e os períodos em abas à direita -->
  <TopoPagina titulo="Retrospectiva" :resumo="periodo.titulo" descricao="O que você assistiu e as vozes que estavam junto.">
    <template #direita><Abas v-model="id" :abas="abasPeriodo" rotulo="Período" direita /></template>
  </TopoPagina>

  <div class="retro d-grid gap-md">

    <EstadoVazio
      v-if="vazio(resumo)"
      titulo="Nada assistido neste período"
      :texto="ehAno
        ? 'Marque o que você vê como assistido (ou ligue o Trakt em Configurações → Importar) e a sua retrospectiva se monta sozinha.'
        : 'Ainda não há nada marcado como assistido neste mês. Que tal ver o ano inteiro?'"
    />

    <template v-else>
      <header class="abertura d-grid gap-sx">
        <p class="sobre">{{ periodo.titulo }}</p>
        <h2>Você assistiu <span class="dourado">{{ contar(resumo.titulos, 'título', 'títulos') }}</span></h2>
        <p class="frase">{{ frase }}</p>
        <button v-if="temCartaoRetrospectiva(dadosDoCartao)" class="btn-principal pequeno compartilhar d-inline-flex align-center gap-sx" type="button" @click="abrirCartao">
          <svg class="traco" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="18" cy="5" r="2.5" />
            <circle cx="6" cy="12" r="2.5" />
            <circle cx="18" cy="19" r="2.5" />
            <path d="m8.2 10.8 7.6-4.2M8.2 13.2l7.6 4.2" />
          </svg>
          Compartilhar
        </button>
      </header>

      <NumerosDaRetrospectiva :resumo="resumo" />
      <VozDaRetrospectiva :topo="topo" :estado="estadoVozes" />
      <DestaquesDaRetrospectiva :resumo="resumo" :eh-ano="ehAno" />

      <div>
        <FaixaTitulos id="retro-series" titulo="As séries que mais ocuparam seu tempo" icone="▶" :itens="series" :minimo="1" @abrir="ui.abrirDetalhes" />
        <FaixaTitulos id="retro-filmes" titulo="Os filmes do período" icone="✦" :itens="filmes" :minimo="1" @abrir="ui.abrirDetalhes" />
      </div>
    </template>
  </div>

  <ModalCartaoCompartilhar
    v-if="jaAbriuCartao"
    :aberto="cartaoAberto"
    :dados="dadosDoCartao"
    :gerador="gerarCartao"
    :nome-do-arquivo="nomeDeArquivo('must-watch', 'retrospectiva', periodo.id)"
    descricao="Os seus números do período e a voz que mais te acompanhou — numa imagem para postar."
    @fechar="cartaoAberto = false"
  />
</template>

<style scoped>
/* minmax(0, 1fr): sem isso a coluna da grade cresce até o conteúdo mais largo (a fileira de
   pôsteres da voz, as faixas) e a tela inteira ganha rolagem de lado no celular */
.retro {
  grid-template-columns: minmax(0, 1fr);
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
  padding-bottom: 32px;
}
.abertura { text-align: center; }
.sobre { margin: 0; color: var(--gold); font-family: var(--ui); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.abertura h2 { margin: 0; font-family: var(--display); font-size: clamp(2rem, 6vw, 3rem); line-height: 1.05; }
.dourado { color: var(--gold); }
.frase { margin: 0; color: var(--muted); font-size: 1rem; }
.compartilhar { justify-self: center; margin-top: 8px; }
.compartilhar svg { width: 16px; height: 16px; }
</style>
