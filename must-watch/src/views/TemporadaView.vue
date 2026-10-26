<script setup>
/*
 * Página de uma temporada: /serie/:serieId/temporada/:temporada
 * Abas Episódios (marcar vistos, progresso) e Elenco (quem aparece nesta temporada, com os
 * dubladores filtrados por ela). Quem carrega é useTemporada; os vistos e o progresso,
 * useVistosDaTemporada; o elenco (só ao abrir a aba), useElencoDaTemporada.
 */
import { computed, defineAsyncComponent, nextTick, ref, watchEffect } from 'vue'
import { seoNaoEncontrado, seoTemporada } from '@/utils/seo'
import { useRoute, useRouter } from 'vue-router'
import { imagem, imagemFundo, srcsetBanner, srcsetCena } from '@/services/tmdb/imagens'
import { useMediaQuery } from '@vueuse/core'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useTemporada } from '@/composables/useTemporada'
import { useVistosDaTemporada } from '@/composables/useVistosDaTemporada'
import { useElencoDaTemporada } from '@/composables/useElencoDaTemporada'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useCartaoCompartilhar } from '@/composables/useCartaoCompartilhar'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { voltarPara } from '@/utils/navegacao'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { dataCurta as formatarData, plural, rotuloEstreia } from '@/utils/midia'
import { dadosDaTemporada, nomeDeArquivo, notasDosEpisodios } from '@/utils/cartaoCompartilhar'
import { proximoNaoVisto } from '@/utils/temporadas'
import { dataLocal } from '@/utils/descobrir'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Abas from '@/components/Abas.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import BotaoAcompanhar from '@/components/BotaoAcompanhar.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import { useJaAbriu } from '@/composables/useJaAbriu'
import ReacoesEpisodio from '@/components/ReacoesEpisodio.vue'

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
  serieId, numero, serie, episodios, carregando, erro, chave, temporada, tituloTemporada, podeAcompanhar,
} = useTemporada({
  aoCarregar: (dados) => {
    if (dados.chave) dublagens.carregar(dados.chave) // dublagens: vem do elenco, logo abaixo
    focarEpisodio()
  },
})

const {
  vistoEp, todosVistos, proximoAqui, progresso, vistosAnimado, pctAnimado,
  alternarEpisodio, alternarTodos, processando,
  reagindo, reacaoEp, reagir, reacoesDaTemporada,
} = useVistosDaTemporada({ serieId, numero, chave, serie, episodios, temporada })

// SEO (utils/seo.js): "Série: 2ª temporada, episódios e dublagem" e os dados estruturados
watchEffect(() => {
  if (serie.value) seoTemporada({ serieId: serieId.value, serie: serie.value.titulo, temporada: numero.value, imagem: temporada.value?.poster || serie.value.poster })
  else if (erro.value) seoNaoEncontrado('Temporada não encontrada')
})

const { elenco, carregandoElenco, listaElenco, comFotoLocal, dubladoresNaTemporada, dublagens } = useElencoDaTemporada({
  serieId, numero, chave, ativa: computed(() => aba.value === 'elenco'),
})

// ?episodio=N (vindo do "Continuar assistindo" ou das novidades): rola até ele e destaca
const focarEpisodio = () => irParaEpisodio(Number(route.query.episodio))
// "Ir para o próximo": o primeiro já exibido que a pessoa não marcou (utils/temporadas.js)
const proximo = computed(() => proximoNaoVisto(episodios.value || [], vistoEp, dataLocal(new Date())))
async function irParaEpisodio(alvo) {
  if (!alvo) return
  await nextTick()
  requestAnimationFrame(() => {
    const el = document.getElementById(`episodio-${serieId.value}-${numero.value}-${alvo}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('destacado')
    window.setTimeout(() => el.classList.remove('destacado'), 1800)
  })
}

/* ── navegar ─────────────────────────────────────────────────────────────────── */

// "28 nov. 2025": sem os "de", a linha do episódio cabe ao lado da miniatura no celular
const dataDoEpisodio = (data) => formatarData(data).replaceAll(' de ', ' ')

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

    <EstadoVazio
      v-if="erro"
      class="detalhe-erro"
      titulo="Não foi possível carregar a temporada"
      texto="Verifique sua conexão e tente novamente.">
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </EstadoVazio>

    <template v-else-if="serie">
      <!-- o banner, igual ao da página do título (assets/components/_hero-banner.scss): a cena da
           série de ponta a ponta no computador; no celular, a galeria -->
      <section
        class="hero hero-topo hero-pagina hero-celular hero-banner"
        :style="serie.fundo && !telaLarga ? { '--backdrop': `url(${imagemFundo(serie.fundo)})` } : undefined"
      >
        <div class="hero-backdrop" :class="{ 'com-galeria': serie.cenas?.length > 1 }" aria-hidden="true"></div>
        <img
          v-if="telaLarga && serie.fundo"
          class="hero-cena"
          :src="imagemFundo(serie.fundo)"
          :srcset="srcsetBanner(serie.fundo)"
          sizes="max(100vw, 107vh)"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <!-- celular: cenas da série deslizando (a primeira é o fundo) -->
        <HeroGaleria :cenas="serie.cenas || []" :titulo="serie.titulo" />
        <div class="hero-overlay" aria-hidden="true"></div>
        <div class="hero-inner">
          <!-- o pôster só no tablet em pé e no celular sai pelo _hero-celular.scss; no computador, a cena basta -->
          <div v-if="!telaLarga" class="poster-wrap">
            <img v-if="temporada?.poster || serie.poster" class="poster" :src="imagem(temporada?.poster || serie.poster)" :alt="`Pôster de ${tituloTemporada}`" />
            <div v-else class="poster vazio">sem pôster</div>
          </div>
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
              <span v-if="serie.classificacao" class="classif">{{ serie.classificacao.codigo }}</span>
              <span v-if="temporada?.estreia">{{ temporada.estreia.slice(0, 4) }}</span>
              <span>{{ plural(episodios.length || temporada?.episodios || 0, 'episódio', 'episódios') }}</span>
            </div>

            <!-- progresso na temporada, as suas reações e o próximo episódio (o mesmo da página da série) -->
            <ProgressoBanner
              v-if="episodios.length"
              :vistos="progresso.vistos ? vistosAnimado : 0"
              :total="progresso.lancados"
              :pct="progresso.pct"
              :pct-animado="pctAnimado"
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
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              </AcaoIcone>
            </div>
            <p v-if="podeAcompanhar && !episodios.length" class="banner-agenda">
              {{ temporada?.estreia ? `Estreia ${rotuloEstreia(temporada.estreia)}` : 'Data de estreia ainda não confirmada' }}
            </p>
            <SinopseBanner :texto="temporada?.sinopse || ''" />
          </div>
        </div>
      </section>

      <main class="conteudo">
        <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Seções da temporada" />

        <section v-if="aba === 'episodios'" class="painel">
          <!-- já começou a temporada: um toque leva ao próximo que não viu (a lista no celular é longa) -->
          <button v-if="!carregando && proximo" class="pilula destaque ir-proximo m-b-default" type="button" @click="irParaEpisodio(proximo)">
            Ir para o E{{ proximo }}, o próximo que você não viu
          </button>
          <div v-if="carregando" class="episodios-lista">
            <div v-for="n in 3" :key="n" class="episodio-item esqueleto episodio-esqueleto" aria-hidden="true"></div>
          </div>
          <div v-else-if="episodios.length" class="episodios-lista">
            <article
              v-for="episodio in episodios"
              :id="`episodio-${serieId}-${numero}-${episodio.numero}`"
              :key="episodio.id || episodio.numero"
              class="episodio-item lista-longa-item"
              role="button"
              tabindex="0"
              @click="abrirEpisodio(episodio)"
              @keydown.enter.prevent="abrirEpisodio(episodio)"
              @keydown.space.prevent="abrirEpisodio(episodio)"
            >
              <div class="episodio-capa">
                <!-- nítida no tamanho do cartão (srcset) e só baixada quando chega perto da tela (lazy) -->
                <img
                  v-surgir
                  v-if="episodio.imagem"
                  :src="imagem(episodio.imagem, 'm')"
                  :srcset="srcsetCena(episodio.imagem)"
                  sizes="(max-width: 560px) 128px, (max-width: 760px) 100vw, 320px"
                  :alt="`${episodio.numero}. ${episodio.nome}`"
                  loading="lazy"
                  decoding="async"
                />
                <div v-else class="episodio-capa-vazia">E{{ episodio.numero }}</div>
                <span v-if="vistoEp(episodio.numero)" class="episodio-selo" :title="reacaoEp(episodio.numero)?.rotulo">{{ reacaoEp(episodio.numero)?.emoji || '✓' }} VISTO</span>
              </div>
              <div class="episodio-corpo">
                <span class="episodio-meta">EP. {{ episodio.numero }}</span>
                <div class="episodio-titulo">
                  <h3>{{ episodio.nome }}</h3>
                </div>
                <!-- data, duração e nota numa linha só, alinhadas pelo centro (a ★ de texto descia) -->
                <div v-if="episodio.data || episodio.duracao || episodio.nota" class="episodio-info d-flex flex-wrap align-center txt-color-muted">
                  <span v-if="episodio.data">{{ dataDoEpisodio(episodio.data) }}</span>
                  <span v-if="episodio.duracao">{{ episodio.duracao }} min</span>
                  <span v-if="episodio.nota" class="episodio-nota d-flex align-center"><IconeApp nome="estrela" />{{ episodio.nota }}</span>
                </div>
                <!-- acabou de marcar: "Como foi?" por alguns segundos (utils/reacoes.js) -->
                <ReacoesEpisodio
                  v-if="reagindo === episodio.numero"
                  class="episodio-reacoes"
                  compacta
                  :valor="reacaoEp(episodio.numero)?.id || null"
                  @escolher="reagir(episodio, $event)"
                />
              </div>
              <!-- fora do corpo: no celular ocupa a largura toda do cartão, embaixo da miniatura -->
              <p class="episodio-sinopse">{{ episodio.sinopse || 'Sinopse ainda não disponível.' }}</p>
              <!-- visto: no canto de cima à direita do cartão -->
              <button
                class="botao-redondo episodio-olho"
                :class="{ on: vistoEp(episodio.numero) }"
                :aria-label="vistoEp(episodio.numero) ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
                :title="vistoEp(episodio.numero) ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
                @click.stop="alternarEpisodio(episodio)"
              >
                <svg v-if="vistoEp(episodio.numero)" viewBox="0 0 24 24" aria-hidden="true"><path class="check" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                <IconeApp nome="olho" v-else />
              </button>
            </article>
          </div>
          <p v-else class="episodios-vazio">Nenhum episódio disponível para esta temporada.</p>
        </section>

        <section v-else class="painel">
          <div v-if="carregandoElenco || elenco === null" class="grade-elenco">
            <div v-for="n in 8" :key="n" class="esqueleto elenco-esqueleto" aria-hidden="true"></div>
          </div>
          <template v-else-if="elenco.length">
            <BuscaLista v-model="listaElenco.busca.value" :aproximado="listaElenco.aproximado.value" placeholder="Buscar ator ou personagem" rotulo="Buscar no elenco" />
            <div v-if="listaElenco.visiveis.value.length" class="grade-elenco">
              <CartaoPessoa
                v-for="pessoa in listaElenco.visiveis.value"
                :key="pessoa.id"
                :pessoa="comFotoLocal(pessoa)"
                :dubladores="dubladoresNaTemporada(pessoa)"
                @abrir="abrirPessoa"
                @ver-dubladores="atorVendo = $event"
              />
            </div>
            <p v-else class="episodios-vazio">Ninguém encontrado para essa busca.</p>
            <div v-if="listaElenco.restantes.value > 0" class="mais">
              <button class="btn contorno radius-md smaller" type="button" @click="listaElenco.carregarMais()">
                Carregar mais ({{ listaElenco.restantes.value }})
              </button>
            </div>
          </template>
          <p v-else class="episodios-vazio">Elenco desta temporada não disponível.</p>
        </section>
      </main>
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

.original { color: var(--muted); font-size: 12px; font-style: italic; margin: 0 0 16px; }
.serie-link { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; font-family: var(--ui); text-align: inherit; }
.serie-link:hover { color: var(--gold); text-decoration: underline; }
.classif { color: var(--cream); font-weight: 800; border: 1px solid rgba(244, 237, 224, 0.3); border-radius: 5px; padding: 4px 8px; }
/* o banner é o da página do título (_hero-banner.scss); o conteúdo embaixo, na mesma largura dele */
.temporada-page .conteudo { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); }
/* elenco: 2 por linha, como na página do título (1 no celular) */
.grade-elenco { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.elenco-esqueleto { height: 70px; border-radius: 14px; }
@media (max-width: 760px) { .grade-elenco { grid-template-columns: minmax(0, 1fr); } }
.mais { display: flex; justify-content: center; margin-top: 24px; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto; display: grid; gap: 16px; }
.carregando .linha { height: 18px; border-radius: 8px; }
.carregando .destaque { height: 42px; width: 60%; }

/* ── episódios e abas (mesmo visual da página do título) ── */
.painel { animation: subir 0.25s ease both; }
.episodios {
  margin-top: 32px;
  padding-top: 32px;
  border-top: 1px solid rgba(244, 237, 224, 0.09);
}
.episodios-cabecalho {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.episodios-cabecalho h2 {
  margin: 0;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.65rem;
  line-height: 1.05;
}
.progresso-episodios {
  color: var(--teal);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  white-space: nowrap;
}
.episodios-cabecalho-acoes {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
.temporada-marcar-todos {
  border: 1px solid rgba(111, 168, 160, 0.38);
  border-radius: 999px;
  background: rgba(111, 168, 160, 0.06);
  color: var(--teal);
  padding: 8px 16px;
  font-family: var(--ui);
  font-size: 10.5px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.temporada-marcar-todos:hover:not(:disabled) {
  background: rgba(111, 168, 160, 0.12);
  border-color: var(--teal);
}
.temporada-marcar-todos:disabled {
  cursor: wait;
  opacity: 0.55;
}
.episodios-lista {
  display: grid;
  gap: 16px;
}
/* telas largas: os episódios em duas colunas (na largura da Início, uma só ficava esticada) */
@media (min-width: 1100px) {
  .episodios-lista { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.episodio-item {
  --altura-estimada: 180px; /* lista longa: altura reservada antes de desenhar (no celular compacto, menos) */
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas: 'capa corpo' 'capa sinopse';
  gap: 0 16px;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 16px;
  background: rgba(244, 237, 224, 0.025);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.episodio-item:hover, .episodio-item:focus-visible {
  background: rgba(244, 237, 224, 0.055);
  border-color: rgba(244, 237, 224, 0.16);
  transform: translateY(-1px);
  outline: none;
}
.episodio-item.destacado {
  border-color: rgba(var(--gold-rgb), 0.72);
  box-shadow: 0 0 0 2px rgba(var(--gold-rgb), 0.14), 0 14px 36px rgba(0, 0, 0, 0.24);
}
.episodio-capa {
  position: relative;
  min-height: 112px;
  background: var(--ink-2);
}
.episodio-capa img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 112px;
  object-fit: cover;
}
.episodio-capa-vazia {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-height: 112px;
  color: var(--muted);
  font-family: var(--display);
  font-size: 1.4rem;
}
.episodio-selo {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 4px 8px;
  border-radius: 7px;
  background: var(--teal);
  color: #0e1a18;
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.1em;
}
.episodio-capa { grid-area: capa; }
.episodio-corpo {
  grid-area: corpo;
  padding: 16px 56px 8px 0; /* à direita, o espaço do visto (o texto não passa por baixo) */
  text-align: left;
}
.episodio-meta {
  display: block;
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.episodio-corpo h3 {
  margin: 8px 0 4px;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.15rem;
}
.episodio-sinopse {
  grid-area: sinopse;
  margin: 0;
  padding: 0 16px 16px 0;
  color: rgba(246, 239, 221, 0.66);
  font-size: 12.5px;
  line-height: 1.62;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.episodio-titulo { margin: 8px 0; }
.episodio-titulo h3 { margin: 0; min-width: 0; }
.episodio-item { position: relative; }
.episodio-olho {
  position: absolute;
  top: 16px;
  right: 16px;
  margin: 0;
}
.episodio-olho.on {
  background: var(--teal);
}
.episodio-olho .check {
  stroke: #0e1a18;
  stroke-width: 2.6;
}
.episodio-info { gap: 0 16px; overflow: hidden; font-size: 12px; line-height: 16px; }
/* separador "·" no meio do espaço antes de cada item; o do primeiro de cada linha fica fora da
   caixa e é cortado (overflow) — se a linha quebrar, ela não começa com um "·" solto */
.episodio-info > span { position: relative; }
.episodio-info > span::before { content: '·'; position: absolute; left: -10px; color: var(--muted); font-weight: 400; }
.episodio-nota { color: var(--gold); font-weight: 700; }
.episodio-nota svg { width: 12px; height: 12px; margin-right: 4px; fill: currentColor; stroke: none; }
.episodio-esqueleto {
  min-height: 132px;
}
.episodios-vazio {
  margin: 16px 0 0;
  padding: 16px;
  border: 1px dashed rgba(244, 237, 224, 0.12);
  border-radius: 14px;
  color: var(--muted);
  font-size: 12px;
  text-align: left;
}
.modal-episodios-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(7, 5, 3, 0.78);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.modal-episodios {
  width: min(760px, 100%);
  max-height: min(82vh, 820px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 20px;
  background: #17120d;
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.55);
}
.modal-episodios-cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 24px 16px;
  border-bottom: 1px solid rgba(244, 237, 224, 0.08);
}
.modal-episodios-cabecalho h2 { margin: 4px 0 4px; font-family: var(--display); font-size: 1.65rem; line-height: 1; }
.modal-episodios-cabecalho p { margin: 0; color: var(--muted); font-size: 12px; }
.modal-episodios-corpo { min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 16px 24px 24px; }
.modal-episodios-lista { display: grid; gap: 8px; }
.modal-episodio-item { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 16px 16px; border: 1px solid rgba(244,237,224,0.07); border-radius: 12px; background: rgba(244,237,224,0.03); }
.modal-episodio-numero { color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: .08em; }
.modal-episodio-info { min-width: 0; }
.modal-episodio-info strong { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.modal-episodio-info span { display: block; margin-top: 4px; color: var(--muted); font-size: 11px; }
.modal-episodio-personagem { max-width: 220px; color: var(--muted); font-size: 11px; text-align: right; }
.modal-episodios-carregando, .modal-episodios-vazio { color: var(--muted); font-size: 13px; padding: 16px 4px; }
@media (max-width: 760px) {
  .acoes-secundarias   .episodios-cabecalho { align-items: flex-start; flex-direction: column; gap: 8px; }
  .episodios-cabecalho-acoes { justify-content: flex-start; width: 100%; }
  .episodio-item { grid-template-columns: 1fr; grid-template-rows: none; grid-template-areas: 'capa' 'corpo' 'sinopse'; gap: 0; }
  .episodio-capa { min-height: 170px; }
  .episodio-capa img, .episodio-capa-vazia { min-height: 170px; }
  .episodio-corpo { padding: 16px 16px 8px; }
  .episodio-sinopse { padding: 0 16px 16px; }
  .modal-episodios-backdrop { padding: 16px; place-items: end center; }
  .modal-episodios { max-height: 88vh; border-radius: 18px 18px 0 0; }
  .modal-episodios-cabecalho { padding: 16px 16px 16px; }
  .modal-episodios-corpo { padding: 16px 16px 16px; }
  .modal-episodio-item { grid-template-columns: 62px minmax(0, 1fr); }
  .modal-episodio-personagem { grid-column: 2; max-width: none; text-align: left; }
}
/*
 * celular: lista compacta — miniatura 16:9 à esquerda, texto à direita, sinopse em 2 linhas.
 * Antes cada episódio era a cena na largura toda + o texto (16 episódios ≈ 5.500px de página).
 */
@media (max-width: 560px) {
  /*
   * cartão compacto: miniatura 16:9 + número, data, duração e nota + o nome (com o olho) na
   * primeira linha; a sinopse embaixo, na largura toda (antes ficava espremida ao lado da imagem).
   * O .episodio-corpo vira `display: contents` para os filhos entrarem na grade do cartão.
   */
  /* o topo encosta menos nas abas (a cápsula já tem 32px em cima) */
  section.hero.hero-celular { padding-bottom: 8px; }
  .episodios-lista { gap: 8px; }
  .episodio-item {
    --altura-estimada: 136px;
    grid-template-columns: 128px minmax(0, 1fr);
    grid-template-areas: 'capa corpo' 'sinopse sinopse';
    gap: 8px 16px;
    padding: 8px 8px 16px;
    border-radius: 16px;
  }
  .episodio-capa { aspect-ratio: 16 / 9; overflow: hidden; border-radius: 8px; }
  .episodio-capa, .episodio-capa img, .episodio-capa-vazia { min-height: 0; }
  .episodio-capa-vazia { font-size: 1rem; }
  .episodio-selo { left: 4px; bottom: 4px; padding: 2px 4px; }
  /* número, nome e a linha de data/duração/nota juntos, no meio da altura da miniatura */
  .episodio-corpo { align-self: center; padding: 0; }
  /* o visto fica no canto: só o número e o nome (na altura dele) abrem espaço */
  .episodio-meta, .episodio-titulo { padding-right: 32px; }
  .episodio-olho { top: 8px; right: 8px; }
  .episodio-meta { font-size: 10.5px; }
  .episodio-corpo h3 {
    font-size: 0.95rem; line-height: 1.25;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .episodio-sinopse { padding: 0 8px; font-size: 12px; line-height: 1.5; -webkit-line-clamp: 2; }
  .episodio-esqueleto { min-height: 136px; }
  .ir-proximo { width: 100%; }
}
</style>
