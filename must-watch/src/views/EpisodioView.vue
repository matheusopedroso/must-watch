<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { detalhesEpisodio, imagem, imagemFundo, ondeAssistir, resumoSerie, srcsetCena } from '@/services/tmdb'
import Abas from '@/components/Abas.vue'
import OndeAssistir from '@/components/OndeAssistir.vue'
import GaleriaImagens from '@/components/GaleriaImagens.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import SecaoAvaliacoes from '@/components/titulo/SecaoAvaliacoes.vue'
import ModalDubladores from '@/components/ModalDubladores.vue'
import ModalDublador from '@/components/ModalDublador.vue'
import { useMarcarAnteriores } from '@/composables/useMarcarAnteriores'
import { voltarPara } from '@/utils/navegacao'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import ModalCartaoCompartilhar from '@/components/ModalCartaoCompartilhar.vue'
import { useConfigStore } from '@/stores/config'
import { dadosDoEpisodio, temCartao } from '@/utils/cartaoCompartilhar'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { usePlano } from '@/composables/usePlano'

const oferecerAnteriores = useMarcarAnteriores()
const config = useConfigStore()
const plano = usePlano()

const route = useRoute()
const router = useRouter()
const historico = useHistoricoStore()
const avaliacoes = useAvaliacoesStore()
const ui = useUiStore()
const conta = useContaStore()
const painelAvaliacoes = ref(null)
const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()

const episodio = ref(null)
const serie = ref(null)
const provedoresSerie = ref(null) // onde assistir a série (o episódio não tem esse dado no TMDB)
const erro = ref(false)
const quantidadeVisivel = ref(12)
const abaElenco = ref('principais')

const serieId = computed(() => Number(route.params.serieId))
const temporada = computed(() => Number(route.params.temporada))
const numero = computed(() => Number(route.params.episodio))
const serieChave = computed(() => (serieId.value ? `serie:${serieId.value}` : null))
/* chave do episódio, no mesmo formato dos episódios vistos: serie:1399:s1e3 */
const chaveEpisodio = computed(() =>
  serieChave.value && temporada.value && numero.value ? `${serieChave.value}:s${temporada.value}e${numero.value}` : null,
)
/* rola até a seção de avaliações */
/* "⋮ Mais": links externos do episódio num modal (como na página do título) */
const vendoMaisAcoes = ref(false)
const maisAcoes = computed(() => [
  episodio.value?.imdb && { id: 'imdb', icone: 'externo', rotulo: 'Ver no IMDb', descricao: 'Notas, elenco completo e curiosidades do episódio' },
].filter(Boolean))
function escolherMaisAcao(acao) {
  vendoMaisAcoes.value = false
  if (acao === 'imdb' && episodio.value?.imdb) window.open(`https://www.imdb.com/title/${episodio.value.imdb}/`, '_blank', 'noopener')
}

// abas como nas páginas de título e temporada (aba na URL: ?aba=elenco)
// avaliações viraram seção no fim da aba Detalhes (não são mais aba)
const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco'], padrao: 'detalhes' })
const ABAS = [
  { id: 'detalhes', rotulo: 'Detalhes' },
  { id: 'elenco', rotulo: 'Elenco' },
]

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
const tituloAvaliacao = computed(() => {
  const nome = episodio.value?.nome ? ` · ${episodio.value.nome}` : ''
  return `${serie.value?.name || 'Série'} — T${temporada.value}E${numero.value}${nome}`
})
const midiaSerie = computed(() => ({
  id: serieId.value,
  tipo: 'serie',
  chave: serieChave.value,
  titulo: serie.value?.name || 'Série',
}))
const visto = computed(() =>
  serieChave.value && temporada.value && numero.value
    ? historico.episodioVisto(serieChave.value, temporada.value, numero.value)
    : false,
)
const gruposElenco = computed(() => ({
  principais: episodio.value?.elencoPrincipal || episodio.value?.elenco || [],
  convidados: episodio.value?.convidados || [],
  extras: episodio.value?.extras || [],
}))

/* só as categorias que têm gente (antes era v-show no botão, dentro do v-for) */
const ABAS_ELENCO = computed(() => [
  { id: 'principais', rotulo: 'Atores principais', total: gruposElenco.value.principais.length },
  { id: 'convidados', rotulo: 'Convidados', total: gruposElenco.value.convidados.length },
  { id: 'extras', rotulo: 'Extras', total: gruposElenco.value.extras.length },
].filter((g) => g.total > 0))

const elencoAtual = computed(() => gruposElenco.value[abaElenco.value] || [])
const elencoVisivel = computed(() => elencoAtual.value.slice(0, quantidadeVisivel.value))
// fotos do complemento local para quem aparece sem foto (uma consulta a cada 30)
watch(elencoVisivel, (lista) => {
  const ids = (lista || []).map((p) => p.id).filter(Boolean)
  if (ids.length) usePessoasStore().carregarVarios(ids)
}, { immediate: true })
const podeCarregarMais = computed(() => quantidadeVisivel.value < elencoAtual.value.length)
const quantidadeRestante = computed(() =>
  Math.min(12, Math.max(0, elencoAtual.value.length - quantidadeVisivel.value)),
)

// trocar de categoria recomeça a paginação do elenco
watch(abaElenco, () => { quantidadeVisivel.value = 12 })

function formatarData(data) {
  if (!data) return ''
  const partes = data.split('-')
  if (partes.length !== 3) return data
  return new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatarDuracao(duracao) {
  return duracao ? `${duracao} min` : ''
}

// voltar leva à temporada do episódio (mesmo chegando por outro caminho)
function voltar() {
  voltarPara(router, { name: 'temporada', params: { serieId: serieId.value, temporada: temporada.value } })
}

async function compartilhar() {
  if (!episodio.value) return
  const url = window.location.href
  try {
    if (navigator.share) {
      await navigator.share({
        title: `${episodio.value.nome} · ${serie.value?.name || 'Série'}`,
        text: `Confira ${episodio.value.nome} no Must Watch`,
        url,
      })
      return
    }
    await navigator.clipboard?.writeText(url)
  } catch {
    /* cancelamento/indisponibilidade do compartilhamento não é erro da tela */
  }
}

function abrirPessoa(pessoa) {
  const idPessoa = idDaPessoa(pessoa) // TMDB ou id local de dublador sem TMDB
  if (!idPessoa) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id: idPessoa } })
}

// Cartões do elenco: quem vem sem foto do TMDB usa a do complemento local
const comFotoLocal = (p) => {
  const foto = pessoasStore.fotoFinal(p.id, p.foto)
  return foto === p.foto ? p : { ...p, foto }
}

/* ---- Dubladores: vêm do cadastro da série, filtrados pela temporada deste episódio ---- */
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const atorVendo = ref(null)
const atorDublagem = ref(null)

watch(serieChave, (c) => { if (c) dublagens.carregar(c) }, { immediate: true })

// dublador com temporadas marcadas só aparece nas temporadas dele
function dubladoresNoEpisodio(pessoa) {
  const todos = dublagens.dubladoresDe(serieChave.value, pessoa?.id)
  const daTemporada = todos.filter((d) => !d.temporadas?.length || d.temporadas.includes(temporada.value))
  return daTemporada.length ? daTemporada : todos
}

/*
 * A imagem de compartilhar (components/ModalCartaoCompartilhar.vue). Nada aqui consulta nada:
 * a cena, a nota, as tags e a dublagem já estão na tela quando o botão aparece. O dublador
 * escolhido é o do primeiro ator do elenco principal — o protagonista do episódio.
 */
const cartaoAberto = ref(false)
const dublagemDoCartao = computed(() => {
  for (const pessoa of gruposElenco.value.principais.slice(0, 3)) {
    const dub = dubladoresNoEpisodio(pessoa)[0]
    if (dub?.nome) return { dublador: dub.nome, foto: pessoasStore.fotoFinal(idDaPessoa(dub), dub.foto), personagem: pessoa.personagem }
  }
  return null
})
const dadosDoCartao = computed(() => dadosDoEpisodio({
  serie: { nome: serie.value?.name, fundo: serie.value?.backdrop_path },
  episodio: episodio.value,
  temporada: temporada.value,
  numero: numero.value,
  avaliacao: minhaAvaliacao.value,
  dublagem: dublagemDoCartao.value,
  perfil: config.perfil,
  cor: corDoDestaque(destaqueAplicado(config.aparencia, plano.plano.value)),
}))
const podeCompartilharCartao = computed(() => temCartao(dadosDoCartao.value))
const nomeDoArquivoDoCartao = computed(() => [
  (serie.value?.name || 'must-watch').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  `t${temporada.value}e${numero.value}`,
].join('-'))

// dados da série no formato que o cadastro de dublagem espera
const serieParaDublagem = computed(() => ({
  ...midiaSerie.value,
  poster: serie.value?.poster_path || null,
  ano: serie.value?.ano || null,
  temporadasDetalhes: (serie.value?.seasons || [])
    .filter((t) => t.season_number > 0)
    .map((t) => ({ numero: t.season_number })),
}))

async function salvarDubladores(lista) {
  const ator = atorDublagem.value
  if (!ator || !serieChave.value) return
  const ok = await dublagens.definir(serieChave.value, ator, lista, serieParaDublagem.value)
  ui.avisar(ok ? (lista.length ? 'Dubladores salvos ✓' : 'Dubladores removidos') : 'Não foi possível salvar')
  atorDublagem.value = null
}

async function alternarVisto() {
  if (!(await ui.exigirLogin('visto', () => alternarVisto()))) return
  if (!serieChave.value || !temporada.value || !numero.value || !episodio.value) return
  const marcado = historico.alternarEpisodio(
    serieChave.value,
    temporada.value,
    numero.value,
    midiaSerie.value,
  )
  // marcou o 5 com o 1 ao 4 em aberto: pergunta se marca os anteriores também
  if (marcado) await oferecerAnteriores({ serieChave: serieChave.value, serieId: serieId.value, temporada: temporada.value, numero: numero.value, serie: midiaSerie.value, dadosSerie: serie.value })
}

function carregarMais() {
  quantidadeVisivel.value += 12
}

watch(
  [serieId, temporada, numero],
  async ([id, temp, ep]) => {
    episodio.value = null
    serie.value = null
    provedoresSerie.value = null
    erro.value = false
    quantidadeVisivel.value = 12

    if (!id || !temp || !ep) {
      erro.value = true
      return
    }

    try {
      const [dadosEpisodio, dadosSerie, provedores] = await Promise.all([
        detalhesEpisodio(id, temp, ep),
        resumoSerie(id),
        ondeAssistir('serie', id), // em cache: trocar de episódio não consulta de novo
      ])
      if (serieId.value !== id || temporada.value !== temp || numero.value !== ep) return
      episodio.value = dadosEpisodio
      serie.value = dadosSerie
      provedoresSerie.value = provedores
      abaElenco.value = dadosEpisodio.elencoPrincipal?.length ? 'principais' : (
        dadosEpisodio.convidados?.length ? 'convidados' : 'extras'
      )
      quantidadeVisivel.value = 12
      await marcarPelaNotificacao()
    } catch {
      erro.value = true
    }
  },
  { immediate: true },
)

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
</script>

<template>
  <div class="detalhes-page episodio-page">
    <BarraFlutuante
      :titulo="episodio?.nome"
      titulo-fallback="Episódio"
      :compartilhar-desabilitado="!episodio"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro" class="estado detalhe-erro">
      <h2>Não foi possível carregar o episódio</h2>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="episodio">
      <section
        class="hero hero-topo hero-pagina hero-celular"
        :style="episodio.imagem ? { '--backdrop': `url(${imagemFundo(episodio.imagem)})` } : undefined"
      >
        <div class="hero-backdrop" :class="{ 'com-galeria': episodio.cenas?.length > 1 }" aria-hidden="true"></div>
        <!-- celular: imagens do episódio deslizando (a primeira é a principal) -->
        <HeroGaleria :cenas="episodio.cenas || []" :titulo="episodio.nome" episodio />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="foto-wrap">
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
            <span class="tipo-label">Episódio</span>
            <h1>{{ episodio.nome }}</h1>
            <button class="serie-link" type="button" @click="router.push({ name: 'detalhes', params: { tipo: 'serie', id: serieId } })">
              {{ serie?.name || 'Série' }}
            </button>

            <div class="hero-meta">
              <span>S{{ String(temporada).padStart(2, '0') }}E{{ String(numero).padStart(2, '0') }}</span>
              <span v-if="episodio.data">{{ formatarData(episodio.data) }}</span>
              <span v-if="episodio.duracao">{{ formatarDuracao(episodio.duracao) }}</span>
              <span v-if="episodio.nota">★ {{ episodio.nota }}</span>
            </div>

            <p class="descricao-curta">
              {{ episodio.sinopse || 'Descrição do episódio ainda não disponível.' }}
            </p>

            <!-- ações discretas: ícone redondo + rótulo (mesmo padrão do título e da temporada) -->
            <div class="hero-actions linha-acoes">
              <AcaoIcone rotulo="Visto" :titulo="visto ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'" :ativa="visto" @click="alternarVisto">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16.5 9.5" /></svg>
              </AcaoIcone>
              <AcaoIcone
                :rotulo="minhaAvaliacao ? `Sua nota: ${minhaAvaliacao.nota}` : 'Avaliar'"
                :ativa="Boolean(minhaAvaliacao)"
                :titulo="minhaAvaliacao ? 'Editar sua avaliação' : 'Avaliar o episódio'"
                @click="abrirAvaliacao()"
              ><svg viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9Z" /></svg></AcaoIcone>
              <AcaoIcone rotulo="Avaliações" titulo="Ver as avaliações do episódio" @click="irParaAvaliacoes">
                <svg viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4Z" /><path d="M8 9h8M8 12h5" /></svg>
              </AcaoIcone>
              <AcaoIcone
                v-if="podeCompartilharCartao"
                rotulo="Imagem"
                titulo="Gerar uma imagem deste episódio para postar"
                @click="cartaoAberto = true"
              >
                <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m3 16 5-5 4 4 3-3 6 6" /><circle cx="8.5" cy="9" r="1.5" /></svg>
              </AcaoIcone>
              <AcaoIcone rotulo="Compartilhar" @click="compartilhar">
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              </AcaoIcone>
              <AcaoIcone v-if="maisAcoes.length" rotulo="Mais" titulo="Ver no IMDb…" @click="vendoMaisAcoes = true">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="18.5" r="1.4" /></svg>
              </AcaoIcone>
            </div>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <Abas v-model="aba" :abas="ABAS" variante="capsula" grudada rotulo="Seções do episódio" />

        <div v-if="aba === 'detalhes'" class="topo-episodio">
          <section class="painel creditos-painel">
            <div v-if="episodio.direcao.length" class="credito-linha">
              <span class="credito-label">Direção</span>
              <div class="credito-pessoas">
                <button
                  v-for="pessoa in episodio.direcao"
                  :key="pessoa.id"
                  class="credito-pessoa"
                  type="button"
                  @click="abrirPessoa(pessoa)"
                >
                  {{ pessoa.nome }}
                </button>
              </div>
            </div>

            <div v-if="episodio.roteiristas.length" class="credito-linha">
              <span class="credito-label">Roteiro</span>
              <div class="credito-pessoas">
                <button
                  v-for="pessoa in episodio.roteiristas"
                  :key="`${pessoa.id}-${pessoa.trabalho}`"
                  class="credito-pessoa"
                  type="button"
                  @click="abrirPessoa(pessoa)"
                >
                  {{ pessoa.nome }}
                  <small v-if="pessoa.trabalho">{{ pessoa.trabalho }}</small>
                </button>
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

          <Abas v-model="abaElenco" :abas="ABAS_ELENCO" rotulo="Categorias do elenco" />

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
    :aberto="cartaoAberto"
    :dados="dadosDoCartao"
    :cena-url="episodio?.imagem ? imagemFundo(episodio.imagem) : (serie?.backdrop_path ? imagemFundo(serie.backdrop_path) : null)"
    :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
    :nome-do-arquivo="nomeDoArquivoDoCartao"
    @fechar="cartaoAberto = false"
  />
  <ModalDubladores
    :aberto="Boolean(atorVendo)"
    :ator="atorVendo"
    :titulo="serie?.name || ''"
    :lista="atorVendo ? dubladoresNoEpisodio(atorVendo) : []"
    :fonte="dublagens.fonteDe(serieChave)"
    @abrir="abrirPessoa"
    @fechar="atorVendo = null"
  />

  <ModalDublador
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
.descricao-curta { max-width: 68ch; margin: 16px 0 0; color: rgba(246,239,221,0.82); font-size: 12px; line-height: 1.72; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.conteudo { width: min(1040px, calc(100% - 32px)); margin: -4px auto 0; }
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
.credito-pessoas { display: flex; flex-wrap: wrap; gap: 8px; padding: 4px 4px; }
.credito-pessoa { border: 1px solid rgba(244,237,224,0.11); background: rgba(244,237,224,0.035); color: var(--cream); padding: 8px 8px; border-radius: 999px; cursor: pointer; font-size: 12px; }
.credito-pessoa:hover { border-color: rgba(244,237,224,0.24); background: rgba(244,237,224,0.07); }
.credito-pessoa small { color: var(--muted); margin-left: 8px; }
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
  .credito-linha { grid-template-columns: 1fr; gap: 8px; }
  .credito-pessoas { padding: 0 4px; }
}
@media (max-width: 500px) {
  .hero { padding-top: 88px; }
  .conteudo { width: min(100% - 24px, 1040px); }
}
</style>
