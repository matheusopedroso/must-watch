<script setup>
/*
 * Página do episódio. Quem carrega é useEpisodio; o elenco (abas, páginas, fotos),
 * useElencoDoEpisodio; a dublagem (da série, filtrada pela temporada), useDublagemDoEpisodio;
 * as regras, utils/episodio.js. Aqui ficam as ações da tela: visto, avaliar, compartilhar.
 */
import { computed, defineAsyncComponent, nextTick, ref, watchEffect } from 'vue'
import { seoEpisodio, seoNaoEncontrado } from '@/utils/seo'
import { useRoute, useRouter } from 'vue-router'
import { imagem, imagemFundo, srcsetBanner, srcsetCena } from '@/services/tmdb/imagens'
import { useMediaQuery } from '@vueuse/core'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useUiStore } from '@/stores/ui'
import { useEpisodio } from '@/composables/useEpisodio'
import { useElencoDoEpisodio } from '@/composables/useElencoDoEpisodio'
import { useDublagemDoEpisodio } from '@/composables/useDublagemDoEpisodio'
import { useCartaoCompartilhar } from '@/composables/useCartaoCompartilhar'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useMarcarAnteriores } from '@/composables/useMarcarAnteriores'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useConfigStore } from '@/stores/config'
import { abaInicialDoTitulo } from '@/utils/foco'
import {
  duracaoDoEpisodio as formatarDuracao, linkImdbDoEpisodio, opcoesMaisDoEpisodio, serieParaDublagem as paraDublagem,
  tituloDaAvaliacao,
} from '@/utils/episodio'
import { dataCurta as formatarData } from '@/utils/midia'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { voltarPara } from '@/utils/navegacao'
import { dadosDoEpisodio, nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import Abas from '@/components/Abas.vue'
import OndeAssistir from '@/components/OndeAssistir.vue'
import GaleriaImagens from '@/components/GaleriaImagens.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import TagPessoa from '@/components/TagPessoa.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import SecaoAvaliacoes from '@/components/titulo/SecaoAvaliacoes.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import { useJaAbriu } from '@/composables/useJaAbriu'
import ReacoesEpisodio from '@/components/ReacoesEpisodio.vue'

/* modais que baixam no primeiro uso (useJaAbriu), não com a página */
const ModalDubladores = defineAsyncComponent(() => import('@/components/ModalDubladores.vue'))
const ModalDublador = defineAsyncComponent(() => import('@/components/ModalDublador.vue'))
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))

const route = useRoute()
const router = useRouter()
const historico = useHistoricoStore()
const avaliacoes = useAvaliacoesStore()
const ui = useUiStore()
const oferecerAnteriores = useMarcarAnteriores()

/* ── carregar ───────────────────────────────────────────────────────────────── */

const {
  serieId, temporada, numero, serieChave, chaveEpisodio, episodio, serie, provedoresSerie, erro, midiaSerie,
} = useEpisodio({
  aoCarregar: async (dados) => {
    recomecar(dados)
    await marcarPelaNotificacao()
  },
})

/*
 * o banner (computador e tablet): a imagem do episódio na maior versão que o TMDB tem (a de
 * episódio só existe em 300 px e na original); sem ela, a cena da série
 */
const telaLarga = useMediaQuery('(min-width: 561px)')
const cenaDoBanner = computed(() => {
  const still = episodio.value?.imagem
  if (still) return { src: imagem(still, 'g'), srcset: srcsetCena(still) }
  const fundo = serie.value?.backdrop_path
  return fundo ? { src: imagemFundo(fundo), srcset: srcsetBanner(fundo) } : null
})

const {
  abaElenco, gruposElenco, ABAS_ELENCO, elencoAtual, elencoVisivel, podeCarregarMais, quantidadeRestante,
  carregarMais, recomecar, comFotoLocal,
} = useElencoDoEpisodio(episodio)

// SEO (utils/seo.js): "Série T1E2: Nome do episódio" e os dados estruturados
watchEffect(() => {
  if (episodio.value && serie.value) seoEpisodio(episodio.value, serie.value, temporada.value, numero.value)
  else if (erro.value) seoNaoEncontrado('Episódio não encontrado')
})

const serieParaDublagem = computed(() => paraDublagem(midiaSerie.value, serie.value))
const { ehAdmin, atorVendo, atorDublagem, dubladoresNoEpisodio, salvarDubladores, dublagens } = useDublagemDoEpisodio({
  serieChave, temporada, serieDublagem: serieParaDublagem,
})

// abas como nas páginas de título e temporada (aba na URL: ?aba=elenco); avaliações são seção da aba Detalhes
// quem escolheu o foco na dublagem abre direto no Elenco, com as vozes (utils/foco.js)
const configFoco = useConfigStore()
const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco'], padrao: () => abaInicialDoTitulo(configFoco.foco) })
const ABAS = [
  { id: 'detalhes', rotulo: 'Detalhes' },
  { id: 'elenco', rotulo: 'Elenco' },
]

/* ── "⋮ Mais": links externos do episódio ──────────────────────────────────── */

const vendoMaisAcoes = ref(false)
const maisAcoes = computed(() => opcoesMaisDoEpisodio(episodio.value))
function escolherMaisAcao(acao) {
  vendoMaisAcoes.value = false
  const url = acao === 'imdb' && linkImdbDoEpisodio(episodio.value)
  if (url) window.open(url, '_blank', 'noopener')
}

/* ── avaliações ─────────────────────────────────────────────────────────────── */

const painelAvaliacoes = ref(null)
// "Avaliar" do topo: o modal do painel (a lista fica na seção da aba Detalhes)
async function abrirAvaliacao() {
  if (!(await ui.exigirLogin('avaliar', () => painelAvaliacoes.value?.abrirAvaliacao()))) return
  painelAvaliacoes.value?.abrirAvaliacao()
}
// "Avaliações" do topo: leva até a seção, na aba Detalhes
const secaoAvaliacoes = ref(null)
async function irParaAvaliacoes() {
  aba.value = 'detalhes'
  await nextTick()
  secaoAvaliacoes.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const minhaAvaliacao = computed(() => (chaveEpisodio.value ? avaliacoes.obter(chaveEpisodio.value) : null))
const tituloAvaliacao = computed(() => tituloDaAvaliacao({
  serie: serie.value?.name, temporada: temporada.value, numero: numero.value, nome: episodio.value?.nome,
}))

/* ── visto ──────────────────────────────────────────────────────────────────── */

const visto = computed(() => Boolean(chaveEpisodio.value) && historico.episodioVisto(serieChave.value, temporada.value, numero.value))
// a reação ao episódio ("Como foi?", utils/reacoes.js): aparece depois de marcar como visto
const reacao = computed(() => (chaveEpisodio.value ? historico.reacaoDoEpisodio(serieChave.value, temporada.value, numero.value) : null))
async function reagir(id) {
  if (!(await ui.exigirLogin('visto', () => reagir(id)))) return
  historico.reagirEpisodio(serieChave.value, temporada.value, numero.value, id, midiaSerie.value)
}

async function alternarVisto() {
  if (!(await ui.exigirLogin('visto', () => alternarVisto()))) return
  if (!chaveEpisodio.value || !episodio.value) return
  const marcado = historico.alternarEpisodio(serieChave.value, temporada.value, numero.value, midiaSerie.value)
  // marcou o 5 com o 1 ao 4 em aberto: pergunta se marca os anteriores também
  if (marcado) await oferecerAnteriores({ serieChave: serieChave.value, serieId: serieId.value, temporada: temporada.value, numero: numero.value, serie: midiaSerie.value, dadosSerie: serie.value })
}

/*
 * Chegou por "Marcar como visto" na notificação (?visto=1). O service worker não tem a sessão
 * para gravar sozinho, então quem marca é esta tela — e só se ainda não estiver marcado, para
 * um F5 não desmarcar o que o botão acabou de marcar.
 */
async function marcarPelaNotificacao() {
  if (route.query.visto !== '1') return
  router.replace({ query: { ...route.query, visto: undefined } })
  if (visto.value) { ui.avisar('Este episódio já estava marcado'); return }
  await alternarVisto()
}

/* ── navegar, compartilhar ──────────────────────────────────────────────────── */

// voltar leva à temporada do episódio (mesmo chegando por outro caminho)
function voltar() {
  voltarPara(router, { name: 'temporada', params: { serieId: serieId.value, temporada: temporada.value } })
}

function abrirPessoa(pessoa) {
  const idPessoa = idDaPessoa(pessoa) // TMDB ou id local de dublador sem TMDB
  if (!idPessoa) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id: idPessoa } })
}

// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilhar() {
  if (!episodio.value) return
  compartilharNativo({
    titulo: `${episodio.value.nome} · ${serie.value?.name || 'Série'}`,
    texto: `Confira ${episodio.value.nome} no Must Watch`,
  })
}

/*
 * A imagem de compartilhar (components/ModalCartaoCompartilhar.vue). Nada aqui consulta nada:
 * a cena, a nota, as tags e a dublagem já estão na tela quando o botão aparece. O dublador
 * escolhido é o do primeiro ator do elenco principal — o protagonista do episódio.
 */
const { cartaoAberto, dadosDoCartao, podeCompartilharCartao, dublagemDoCartao } = useCartaoCompartilhar(({ cor, perfil, dublagem }) => dadosDoEpisodio({
  serie: { nome: serie.value?.name, fundo: serie.value?.backdrop_path },
  episodio: episodio.value,
  temporada: temporada.value,
  numero: numero.value,
  avaliacao: minhaAvaliacao.value,
  dublagem,
  perfil,
  cor,
}), { elenco: () => gruposElenco.value.principais, dubladoresDe: dubladoresNoEpisodio })
const nomeDoArquivoDoCartao = computed(() => nomeDeArquivo(serie.value?.name || 'must-watch', `t${temporada.value}e${numero.value}`))
// os modais preguiçosos (lá em cima) entram na página na primeira vez que abrem
const montarVendo = useJaAbriu(atorVendo)
const montarEditando = useJaAbriu(atorDublagem)
const montarCartao = useJaAbriu(cartaoAberto)
</script>

<template>
  <div class="detalhes-page episodio-page">
    <BarraFlutuante
      :titulo="episodio?.nome"
      titulo-fallback="Episódio"
      so-celular
      :compartilhar-desabilitado="!episodio"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <EstadoVazio
      v-if="erro"
      class="detalhe-erro"
      titulo="Não foi possível carregar o episódio"
      texto="Verifique sua conexão e tente novamente.">
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </EstadoVazio>

    <template v-else-if="episodio">
      <!-- o banner, igual ao do título e da temporada (assets/components/_hero-banner.scss): a imagem
           do episódio de ponta a ponta no computador (sem ela, a cena da série); no celular, a galeria -->
      <section
        class="hero hero-topo hero-pagina hero-celular hero-banner"
        :style="episodio.imagem && !telaLarga ? { '--backdrop': `url(${imagemFundo(episodio.imagem)})` } : undefined"
      >
        <div class="hero-backdrop" :class="{ 'com-galeria': episodio.cenas?.length > 1 }" aria-hidden="true"></div>
        <img
          v-if="telaLarga && cenaDoBanner"
          class="hero-cena"
          :src="cenaDoBanner.src"
          :srcset="cenaDoBanner.srcset"
          sizes="max(100vw, 107vh)"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <!-- celular: imagens do episódio deslizando (a primeira é a principal) -->
        <HeroGaleria :cenas="episodio.cenas || []" :titulo="episodio.nome" episodio />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <!-- a imagem do episódio em quadro só no tablet em pé (o celular a esconde, _hero-celular.scss);
               no computador ela já é o banner -->
          <div v-if="!telaLarga" class="foto-wrap">
            <img
              v-if="episodio.imagem"
              class="foto-episodio"
              :src="imagem(episodio.imagem, 'g')"
              :srcset="srcsetCena(episodio.imagem)"
              sizes="(max-width: 760px) 100vw, 520px"
              fetchpriority="high"
              :alt="episodio.nome"
            />
            <div v-else class="foto-episodio vazio">sem imagem</div>
          </div>

          <div class="hero-info">
            <button v-if="telaLarga" class="banner-voltar" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <span v-if="!telaLarga" class="tipo-label">Episódio</span>
            <h1 class="titulo-pagina" :class="{ 'titulo-longo': (episodio.nome || '').length > 40 }">{{ episodio.nome }}</h1>
            <button class="serie-link" type="button" @click="router.push({ name: 'detalhes', params: { tipo: 'serie', id: serieId } })">
              {{ serie?.name || 'Série' }}
            </button>

            <div class="hero-meta">
              <span>S{{ String(temporada).padStart(2, '0') }}E{{ String(numero).padStart(2, '0') }}</span>
              <span v-if="episodio.data">{{ formatarData(episodio.data) }}</span>
              <span v-if="episodio.duracao">{{ formatarDuracao(episodio.duracao) }}</span>
              <span v-if="episodio.nota">★ {{ episodio.nota }}</span>
            </div>


            <!-- ações discretas: ícone redondo + rótulo (mesmo padrão do título e da temporada) -->
            <div class="hero-actions linha-acoes">
              <AcaoIcone rotulo="Visto" :titulo="visto ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'" :ativa="visto" @click="alternarVisto">
                <IconeApp nome="visto-circulo" />
              </AcaoIcone>
              <AcaoIcone
                :rotulo="minhaAvaliacao ? `Sua nota: ${minhaAvaliacao.nota}` : 'Avaliar'"
                :ativa="Boolean(minhaAvaliacao)"
                :titulo="minhaAvaliacao ? 'Editar sua avaliação' : 'Avaliar o episódio'"
                @click="abrirAvaliacao()"
              ><IconeApp nome="estrela" /></AcaoIcone>
              <AcaoIcone rotulo="Avaliações" titulo="Ver as avaliações do episódio" @click="irParaAvaliacoes">
                <svg viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4Z" /><path d="M8 9h8M8 12h5" /></svg>
              </AcaoIcone>
              <AcaoIcone
                v-if="podeCompartilharCartao"
                rotulo="Imagem"
                titulo="Gerar uma imagem deste episódio para postar"
                @click="cartaoAberto = true"
              >
                <IconeApp nome="imagem" />
              </AcaoIcone>
              <AcaoIcone rotulo="Compartilhar" @click="compartilhar">
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              </AcaoIcone>
              <AcaoIcone v-if="maisAcoes.length" rotulo="Mais" titulo="Ver no IMDb…" @click="vendoMaisAcoes = true">
                <IconeApp nome="mais-vertical-fino" />
              </AcaoIcone>
            </div>
            <ReacoesEpisodio v-if="visto" class="m-t-default" :valor="reacao" @escolher="reagir" />
            <!-- a sinopse: três linhas e "Mostrar mais" (a mesma do título e da temporada) -->
            <SinopseBanner :texto="episodio.sinopse || ''" />
            <p v-if="!episodio.sinopse" class="banner-sinopse m-0">Descrição do episódio ainda não disponível.</p>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Seções do episódio" />

        <div v-if="aba === 'detalhes'" class="topo-episodio">
          <section class="painel creditos-painel">
            <div v-if="episodio.direcao.length" class="credito-linha">
              <span class="credito-label">Direção</span>
              <div class="credito-pessoas d-flex flex-wrap gap-sx">
                <TagPessoa v-for="pessoa in episodio.direcao" :key="pessoa.id" :id="pessoa.id" :nome="pessoa.nome" papel="diretor" />
              </div>
            </div>

            <div v-if="episodio.roteiristas.length" class="credito-linha">
              <span class="credito-label">Roteiro</span>
              <div class="credito-pessoas d-flex flex-wrap gap-sx">
                <TagPessoa v-for="pessoa in episodio.roteiristas" :key="`${pessoa.id}-${pessoa.trabalho}`" :id="pessoa.id" :nome="pessoa.nome">
                  <small v-if="pessoa.trabalho">{{ pessoa.trabalho }}</small>
                </TagPessoa>
              </div>
            </div>
          </section>
          <OndeAssistir :provedores="provedoresSerie" :titulo="serie?.name || ''" />
          <GaleriaImagens class="galeria-episodio" :imagens="episodio.galeria || []" :titulo="episodio.nome" episodio />
        </div>
        <SecaoAvaliacoes
          v-if="aba === 'detalhes' && chaveEpisodio"
          ref="secaoAvaliacoes"
          :chave="chaveEpisodio"
          :titulo="tituloAvaliacao"
          rotulo="episódio"
          @avaliar="abrirAvaliacao"
        />

        <section v-else-if="aba === 'elenco'" class="painel elenco-painel">
          <div class="section-kicker">Pessoas neste episódio</div>
          <div class="elenco-cabecalho">
            <div>
              <h2>{{ elencoAtual.length }} {{ elencoAtual.length === 1 ? 'pessoa' : 'pessoas' }}</h2>
            </div>
          </div>

          <Abas v-model="abaElenco" :abas="ABAS_ELENCO" rotulo="Categorias do elenco" esquerda />

          <div v-if="elencoVisivel.length" class="lista-pessoas">
            <CartaoPessoa
              v-for="pessoa in elencoVisivel"
              :key="`${abaElenco}-${pessoa.id}`"
              :pessoa="comFotoLocal(pessoa)"
              :dubladores="dubladoresNoEpisodio(pessoa)"
              :pode-editar="ehAdmin"
              @abrir="abrirPessoa"
              @ver-dubladores="atorVendo = $event"
              @editar-dubladores="atorDublagem = $event"
            />
          </div>
          <p v-else class="vazio">Elenco desta categoria não disponível.</p>

          <BotaoCarregarMais v-if="podeCarregarMais" :restantes="quantidadeRestante" @carregar="carregarMais" />
        </section>

        <!-- só o modal de avaliar (o "Avaliar" do topo); a lista fica na seção da aba Detalhes -->
        <PainelAvaliacoes
          v-if="chaveEpisodio"
          ref="painelAvaliacoes"
          :chave="chaveEpisodio"
          :titulo="tituloAvaliacao"
          rotulo="episódio"
          :mostrar-lista="false"
        />

      </main>
    </template>

    <div v-else class="carregando">
      <div class="esqueleto destaque"></div>
      <div class="esqueleto linha"></div>
      <div class="esqueleto linha curta"></div>
      <div class="esqueleto linha"></div>
    </div>
  </div>
  <ModalCartaoCompartilhar
    v-if="montarCartao"
    :aberto="cartaoAberto"
    :dados="dadosDoCartao"
    :cena-url="episodio?.imagem ? imagemFundo(episodio.imagem) : (serie?.backdrop_path ? imagemFundo(serie.backdrop_path) : null)"
    :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
    :nome-do-arquivo="nomeDoArquivoDoCartao"
    @fechar="cartaoAberto = false"
  />
  <ModalDubladores
    v-if="montarVendo"
    :aberto="Boolean(atorVendo)"
    :ator="atorVendo"
    :titulo="serie?.name || ''"
    :lista="atorVendo ? dubladoresNoEpisodio(atorVendo) : []"
    :fonte="dublagens.fonteDe(serieChave)"
    :versoes="dublagens.fichaDe(serieChave)?.versoes || []"
    @abrir="abrirPessoa"
    @fechar="atorVendo = null"
  />

  <ModalDublador
    v-if="montarEditando"
    :aberto="Boolean(atorDublagem)"
    :ator="atorDublagem"
    :titulo="serie?.name || ''"
    :atuais="atorDublagem ? dublagens.dubladoresDe(serieChave, atorDublagem.id) : []"
    :temporadas="serieParaDublagem.temporadasDetalhes.map((t) => t.numero)"
    @salvar="salvarDubladores"
    @fechar="atorDublagem = null"
  />

  <ModalAcoes
    :aberto="vendoMaisAcoes"
    :titulo="episodio?.nome || ''"
    subtitulo="Mais ações"
    :opcoes="maisAcoes"
    @escolher="escolherMaisAcao"
    @fechar="vendoMaisAcoes = false"
  />
</template>

<style scoped>
.episodio-page { min-height: 100vh; padding-bottom: 32px; }
.hero { position: relative; min-height: 430px; padding: 104px 16px 48px; overflow: hidden; isolation: isolate; }
.hero-backdrop, .hero-overlay { position: absolute; inset: 0; z-index: -2; }
.hero-backdrop { background-image: var(--backdrop); background-size: cover; background-position: center; filter: blur(2px) saturate(0.86); transform: scale(1.035); opacity: 0.42; }
.hero-overlay { z-index: -1; background: linear-gradient(180deg, rgba(20,16,10,0.64) 0%, rgba(20,16,10,0.57) 34%, var(--ink) 100%), radial-gradient(circle at 50% 15%, rgba(var(--gold-rgb),0.14), transparent 42%); }
.hero-inner { width: min(1040px, 100%); margin: 0 auto; display: grid; grid-template-columns: 300px minmax(0, 1fr); align-items: center; gap: 32px; }
.foto-wrap { position: relative; }
/* topo no padrão das 3 telas (_hero-pagina): aqui a imagem é a cena 16:9, mais larga */
.hero-pagina { --midia-largura: 320px; }
.foto-episodio { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 16px; background: var(--ink-2); box-shadow: 0 28px 70px rgba(0,0,0,0.58), 0 0 0 1px rgba(244,237,224,0.09); }
.foto-episodio.vazio { display: grid; place-items: center; color: var(--muted); }
.hero-info { max-width: 720px; padding-bottom: 4px; }
.tipo-label { display: inline-flex; padding: 8px 8px; border-radius: 999px; color: var(--teal); border: 1px solid rgba(111,168,160,0.36); background: rgba(20,16,10,0.34); font-size: 12px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase; }
h1 { font-family: var(--display); font-size: clamp(32px, 5vw, 64px); line-height: 0.98; margin: 16px 0 8px; }
.serie-link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.serie-link:hover { text-decoration: underline; }
.hero-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-top: 16px; color: rgba(246,239,221,0.78); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
/* o banner é o do título (_hero-banner.scss); o conteúdo embaixo, na mesma largura dele (a da Início) */
.conteudo { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: -4px auto 0; }
.painel + .painel, .topo-episodio + .painel { margin-top: 16px; }
.creditos-painel { display: grid; gap: 16px; padding-block: 0 24px; }
/* créditos à esquerda, "Onde assistir" à direita (no celular, um embaixo do outro) */
.topo-episodio { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 320px); gap: 32px; align-items: start; }
.topo-episodio > .onde-assistir { margin-top: 0; }
/* imagens do episódio: largura toda, abaixo dos créditos e do "Onde assistir" */
.topo-episodio > .galeria-episodio { grid-column: 1 / -1; margin-top: 0; }
@media (max-width: 760px) {
  .topo-episodio { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .topo-episodio > .onde-assistir { margin-top: 0; margin-bottom: 16px; }
}
.credito-linha { display: grid; grid-template-columns: 94px minmax(0,1fr); gap: 16px; align-items: start; }
.credito-label { color: var(--muted); font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; padding-top: 8px; }
.credito-pessoas { padding: 4px 4px; }
.elenco-cabecalho { margin-bottom: 16px; }
.elenco-cabecalho h2 { margin: 0; font-family: var(--display); font-size: 24px; line-height: 1.05; }
.section-kicker { margin-bottom: 16px; font-size: 12px; } /* base global em _secao-titulo.scss */
.lista-pessoas { display: grid; gap: 8px; }
.vazio { color: var(--muted); font-size: 12px; margin: 16px 0 0; }
.estado { width: min(600px, calc(100% - 32px)); margin: 144px auto 0; text-align: center; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto 0; }
.esqueleto { background: rgba(244,237,224,0.06); border-radius: 16px; }
.esqueleto.destaque { width: min(300px, 78vw); aspect-ratio: 16/9; margin: 0 auto 32px; }
.esqueleto.linha { width: min(700px, 78vw); height: 15px; margin: 0 auto 8px; border-radius: 8px; }
.esqueleto.curta { width: min(420px, 55vw); }
@media (max-width: 760px) {
  .hero { min-height: auto; padding: 96px 16px 32px; }
  .hero-inner { grid-template-columns: 1fr; gap: 16px; align-items: center; }
  .foto-wrap { width: min(560px, 100%); margin: 0 auto; }
  .foto-episodio { width: 100%; }
  .hero-info { text-align: left; }
  .credito-linha { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .credito-pessoas { padding: 0 4px; }
}
@media (max-width: 500px) {
  .hero { padding-top: 88px; }
}
</style>
