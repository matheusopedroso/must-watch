<script setup>
/*
 * Página de uma temporada: /serie/:serieId/temporada/:temporada
 * Abas Episódios (marcar vistos, progresso) e Elenco (quem aparece nesta temporada, com os
 * dubladores filtrados por ela). Quem carrega é useTemporada; os vistos e o progresso,
 * useVistosDaTemporada; o elenco (só ao abrir a aba), useElencoDaTemporada. As abas são
 * components/temporada/EpisodiosTemporada.vue (com o CartaoEpisodio) e ElencoTemporada.vue.
 */
import '@/assets/paginas/pessoaPagina.scss' // o CSS das páginas de pessoa (fora do CSS da primeira abertura)
import { computed, defineAsyncComponent, nextTick, ref, watchEffect } from 'vue'
import { seoTemporada } from '@/utils/seo'
import { useRoute, useRouter } from 'vue-router'
import { imagem, imagemFundo, SIZES_CENA, srcsetBanner } from '@/services/tmdb/imagens'
import { useMediaQuery } from '@vueuse/core'
import { useSpoiler } from '@/composables/useSpoiler'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useTemporada } from '@/composables/useTemporada'
import { useVistosDaTemporada } from '@/composables/useVistosDaTemporada'
import { useElencoDaTemporada } from '@/composables/useElencoDaTemporada'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useCartaoCompartilhar } from '@/composables/useCartaoCompartilhar'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { voltarPara } from '@/utils/navegacao'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { plural, rotuloEstreia } from '@/utils/midia'
import { dadosDaTemporada, nomeDeArquivo, notasDosEpisodios } from '@/utils/cartaoCompartilhar'
import { proximoNaoVisto } from '@/utils/temporadas'
import IconeApp from '@/components/IconeApp.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import Abas from '@/components/Abas.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import BotaoAcompanhar from '@/components/BotaoAcompanhar.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import { useJaAbriu } from '@/composables/useJaAbriu'
import EpisodiosTemporada from '@/components/temporada/EpisodiosTemporada.vue'
import ElencoTemporada from '@/components/temporada/ElencoTemporada.vue'
import { chaveDoDia } from '@/utils/datas'
import SeloClassificacao from '@/components/SeloClassificacao.vue'

/* modais que baixam no primeiro uso (useJaAbriu), não com a página */
const ModalDubladores = defineAsyncComponent(() => import('@/components/ModalDubladores.vue'))
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))

const route = useRoute()
const router = useRouter()
// o banner (computador e tablet): a cena nítida e o voltar em cima do título; no celular, a galeria
const telaLarga = useMediaQuery('(min-width: 561px)')
const avaliacoes = useAvaliacoesStore()

const aba = useAbaNaUrl({ validas: ['episodios', 'elenco'], padrao: 'episodios' })
const ABAS = [
  { id: 'episodios', rotulo: 'Episódios' },
  { id: 'elenco', rotulo: 'Elenco' },
]

const {
  serieId, numero, serie, episodios, carregando, erro, chave, temporada, tituloTemporada, podeAcompanhar, tentarDeNovo,
} = useTemporada({
  aoCarregar: (dados) => {
    if (dados.chave) dublagens.carregar(dados.chave) // dublagens: vem do elenco, logo abaixo
    focarEpisodio()
  },
})

const {
  vistoEp, todosVistos, proximoAqui, progresso, vistosAnimado, pctAnimado, faltaProgresso, dicaProgresso,
  alternarEpisodio, alternarTodos, processando,
  reagindo, reacaoEp, reagir, reacoesDaTemporada,
} = useVistosDaTemporada({ serieId, numero, chave, serie, episodios, temporada })

// SEO (utils/seo.js): "Série: 2ª temporada, episódios e dublagem" e os dados estruturados
watchEffect(() => {
  if (serie.value) seoTemporada({ serieId: serieId.value, serie: serie.value.titulo, temporada: numero.value, imagem: temporada.value?.poster || serie.value.poster })
  // falhou ao carregar: as tags do servidor ficam (functions/previaLink.js). Endereço que não existe
  // já vem do servidor com 404 e noindex; um erro passageiro aqui (rede, o robô do Google) não tira a página da busca
})

const { elenco, carregandoElenco, listaElenco, comFotoLocal, dubladoresNaTemporada, dublagens } = useElencoDaTemporada({
  serieId, numero, chave, ativa: computed(() => aba.value === 'elenco'),
})

// ?episodio=N (vindo do "Continuar assistindo" ou das novidades): rola até ele e destaca
const focarEpisodio = () => irParaEpisodio(Number(route.query.episodio))
// "Ir para o próximo": o primeiro já exibido que a pessoa não marcou (utils/temporadas.js)
const proximo = computed(() => proximoNaoVisto(episodios.value || [], vistoEp, chaveDoDia()))

/* escudo de spoiler nos episódios que você não viu (composables/useSpoiler.js) */
const spoiler = useSpoiler()
const protegidoEp = (n) => spoiler.protegido(chave.value, numero.value, n)
const revelarEp = (ep) => spoiler.revelar(chave.value, numero.value, ep.numero)
async function irParaEpisodio(alvo) {
  if (!alvo) return
  await nextTick()
  requestAnimationFrame(() => {
    const el = document.getElementById(`episodio-${serieId.value}-${numero.value}-${alvo}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    // o foco vai junto (teclado e leitor de tela continuam dali), sem pular a rolagem suave
    el.querySelector('.episodio-abrir')?.focus({ preventScroll: true })
    el.classList.add('destacado')
    window.setTimeout(() => el.classList.remove('destacado'), 1800)
  })
}

/* ── navegar ─────────────────────────────────────────────────────────────────── */

function abrirEpisodio(episodio) {
  router.push({ name: 'episodio', params: { serieId: serieId.value, temporada: numero.value, episodio: episodio.numero } })
}

const atorVendo = ref(null) // modal: dubladores de um ator
function abrirPessoa(pessoa) {
  const id = idDaPessoa(pessoa)
  if (!id) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id } })
}

// voltar sempre leva à série (mesmo vindo do "Continuar assistindo" da Início)
function voltar() {
  voltarPara(router, { name: 'detalhes', params: { tipo: 'serie', id: serieId.value } })
}

/* ── compartilhar ───────────────────────────────────────────────────────────── */

/*
 * A imagem de compartilhar (components/ModalCartaoCompartilhar.vue) — o MESMO cartão do
 * episódio e do filme, com outros três textos: selo = a série, linha = ano e nº de episódios,
 * título = o nome da temporada.
 *
 * No lugar da nota vai a MÉDIA das notas que a pessoa deu aos episódios desta temporada, e no
 * lugar das tags vai o PROGRESSO: uma temporada não se avalia num ponto, se percorre.
 *
 * Nada aqui consulta nada — as notas estão no aparelho (localStorage), o progresso já está na
 * tela e o elenco/dublagem veio com os detalhes da série. A cena é o fundo da série, que o
 * hero já baixou; o elenco da TEMPORADA só é buscado ao abrir a aba, então o dublador sai do
 * elenco da série filtrado por esta temporada, sem pedido novo.
 */
const { cartaoAberto, dadosDoCartao, podeCompartilharCartao, dublagemDoCartao } = useCartaoCompartilhar(({ cor, perfil, dublagem }) => dadosDaTemporada({
  serie: serie.value,
  temporada: temporada.value,
  numero: numero.value,
  episodios: episodios.value.length || temporada.value?.episodios || 0,
  progresso: progresso.value,
  notas: notasDosEpisodios(avaliacoes.dados, `${chave.value}:s${numero.value}e`),
  dublagem,
  perfil,
  cor,
}), { pronto: () => Boolean(serie.value), elenco: () => serie.value?.elenco, dubladoresDe: dubladoresNaTemporada })
const nomeDoArquivoDoCartao = computed(() => nomeDeArquivo(serie.value?.titulo || 'must-watch', tituloTemporada.value))
// os modais preguiçosos (lá em cima) entram na página na primeira vez que abrem
const montarVendo = useJaAbriu(atorVendo)
const montarCartao = useJaAbriu(cartaoAberto)

// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilhar() {
  compartilharNativo({ titulo: `${serie.value?.titulo} · ${tituloTemporada.value}` })
}
</script>

<template>
  <div class="ator-page temporada-page">
    <BarraFlutuante
      :titulo="serie ? `${serie.titulo} · ${tituloTemporada}` : ''"
      titulo-fallback="Temporada"
      so-celular
      :compartilhar-desabilitado="!serie"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <ErroCarregar v-if="erro" class="detalhe-erro" :tipo="erro" o-que="a temporada" @tentar="tentarDeNovo" @voltar="voltar" />

    <template v-else-if="serie">
      <!-- o banner, igual ao da página do título (assets/components/_hero-banner.scss): a cena da
           série de ponta a ponta no computador; no celular, a galeria -->
      <section class="hero hero-topo hero-pagina hero-celular hero-banner">
        <!-- o borrão da cena, na hora (o mesmo da página da série: já em cache); a nítida surge por
             cima quando chega (assets/components/_surgir.scss) -->
        <img v-if="serie.fundo" :key="`borrao${serie.fundo}`" class="hero-borrao borrao" :src="imagem(serie.fundo, 'c')" alt="" aria-hidden="true" />
        <img
          v-if="telaLarga && serie.fundo"
          :key="serie.fundo"
          v-surgir
          class="hero-cena"
          :src="imagemFundo(serie.fundo)"
          :srcset="srcsetBanner(serie.fundo)"
          :sizes="SIZES_CENA"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <!-- celular: cenas da série deslizando (a primeira é o fundo) -->
        <HeroGaleria :cenas="serie.cenas?.length ? serie.cenas : [serie.fundo].filter(Boolean)" :titulo="serie.titulo" :minimo="1" />
        <div class="hero-overlay" aria-hidden="true"></div>
        <div class="hero-inner">
          <div class="hero-info">
            <button v-if="telaLarga" class="banner-voltar" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <span v-if="!telaLarga" class="tipo-label">Temporada</span>
            <h1 class="titulo-pagina" :class="{ 'titulo-longo': (tituloTemporada || '').length > 40 }">{{ tituloTemporada }}</h1>
            <button class="original serie-link alvo-toque-texto" type="button" @click="router.push({ name: 'detalhes', params: { tipo: 'serie', id: serieId } })">
              {{ serie.titulo }}
            </button>

            <div class="hero-meta">
              <SeloClassificacao v-if="serie.classificacao" :codigo="serie.classificacao.codigo" contorno />
              <span v-if="temporada?.estreia">{{ temporada.estreia.slice(0, 4) }}</span>
              <span>{{ plural(episodios.length || temporada?.episodios || 0, 'episódio', 'episódios') }}</span>
            </div>

            <!-- progresso na temporada, quanto falta (discreto), as suas reações e o próximo episódio (o mesmo da página da série) -->
            <ProgressoBanner
              v-if="episodios.length"
              :vistos="progresso.vistos ? vistosAnimado : 0"
              :total="progresso.lancados"
              :pct="progresso.pct"
              :pct-animado="pctAnimado"
              :dica="dicaProgresso"
              :falta="faltaProgresso"
              :proximo="proximoAqui"
              rotulo="Progresso na temporada"
            >
              <p v-if="reacoesDaTemporada.length" class="banner-agenda" aria-label="Suas reações nesta temporada">
                <span v-for="r in reacoesDaTemporada" :key="r.id" class="m-r-default" :title="r.rotulo">{{ r.emoji }} {{ r.total }}</span>
              </p>
            </ProgressoBanner>

            <!-- ações discretas: ícone redondo + rótulo -->
            <div class="linha-acoes">
              <AcaoIcone
                v-if="episodios.length"
                :rotulo="'Vista'"
                :carregando="processando"
                :titulo="todosVistos ? 'Desmarcar temporada' : 'Marcar a temporada inteira como vista'"
                :ativa="todosVistos"
                :disabled="processando"
                @click="alternarTodos"
              ><IconeApp nome="visto-circulo" /></AcaoIcone>
              <BotaoAcompanhar v-if="podeAcompanhar" estilo="acao" :midia="serie" :temporada="numero" />
              <AcaoIcone
                v-if="podeCompartilharCartao"
                rotulo="Imagem"
                titulo="Gerar uma imagem do seu progresso nesta temporada"
                @click="cartaoAberto = true"
              >
                <IconeApp nome="imagem" />
              </AcaoIcone>
              <AcaoIcone rotulo="Compartilhar" @click="compartilhar">
                <IconeApp nome="compartilhar" />
              </AcaoIcone>
            </div>
            <p v-if="podeAcompanhar && !episodios.length" class="banner-agenda">
              {{ temporada?.estreia ? `Estreia ${rotuloEstreia(temporada.estreia)}` : 'Data de estreia ainda não confirmada' }}
            </p>
            <SinopseBanner :texto="temporada?.sinopse || ''" />
          </div>
        </div>
      </section>

      <div class="conteudo">
        <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Seções da temporada" />

        <EpisodiosTemporada
          v-if="aba === 'episodios'"
          class="painel"
          :episodios="episodios"
          :carregando="carregando"
          :proximo="proximo"
          :ancora="`episodio-${serieId}-${numero}`"
          :visto-ep="vistoEp"
          :reacao-ep="reacaoEp"
          :reagindo="reagindo"
          :protegido-ep="protegidoEp"
          @revelar="revelarEp"
          @ir-para="irParaEpisodio"
          @abrir="abrirEpisodio"
          @alternar="alternarEpisodio"
          @reagir="reagir"
        />

        <ElencoTemporada
          v-else
          v-model:busca="listaElenco.busca.value"
          class="painel"
          :carregando="carregandoElenco || elenco === null"
          :total="elenco?.length || 0"
          :visiveis="listaElenco.visiveis.value"
          :aproximado="listaElenco.aproximado.value"
          :restantes="listaElenco.restantes.value"
          :com-foto="comFotoLocal"
          :dubladores-de="dubladoresNaTemporada"
          @abrir="abrirPessoa"
          @ver-dubladores="atorVendo = $event"
          @mais="listaElenco.carregarMais()"
        />
      </div>
    </template>

    <div v-else-if="carregando" class="carregando">
      <div class="esqueleto linha destaque"></div>
      <div class="esqueleto linha"></div>
    </div>

    <ModalCartaoCompartilhar
      v-if="montarCartao"
      :aberto="cartaoAberto"
      :dados="dadosDoCartao"
      :cena-url="serie?.fundo ? imagemFundo(serie.fundo) : null"
      :poster-url="temporada?.poster || serie?.poster ? imagem(temporada?.poster || serie.poster, 'g') : null"
      :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
      :nome-do-arquivo="nomeDoArquivoDoCartao"
      descricao="Seu progresso na temporada, a sua média nos episódios e quem dubla — numa imagem para postar."
      @fechar="cartaoAberto = false"
    />

    <ModalDubladores
      v-if="montarVendo"
      :aberto="Boolean(atorVendo)"
      :ator="atorVendo"
      :titulo="serie?.titulo || ''"
      :lista="atorVendo ? dubladoresNaTemporada(atorVendo) : []"
      :fonte="dublagens.fonteDe(chave)"
      :versoes="dublagens.fichaDe(chave)?.versoes || []"
      @abrir="abrirPessoa"
      @fechar="atorVendo = null"
    />
  </div>
</template>

<style scoped lang="scss">
.original { color: var(--muted); font-size: var(--texto-min); font-style: italic; margin: 0 0 16px; }
.serie-link { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; font-family: var(--ui); text-align: inherit; }
.serie-link:hover { color: var(--gold); text-decoration: underline; }
/* o banner é o da página do título (_hero-banner.scss); o conteúdo embaixo, na mesma largura dele */
.temporada-page .conteudo { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); }
/* as abas (temporada/EpisodiosTemporada.vue e ElencoTemporada.vue) sobem ao trocar */
.painel { animation: subir 0.25s ease both; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto; display: grid; gap: 16px; }
.carregando .linha { height: 16px; border-radius: var(--raio-sx); }
.carregando .destaque { height: 40px; width: 60%; }
</style>
