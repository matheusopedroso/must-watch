<script setup>
import { voltarOu } from '@/utils/navegacao'
import IconeApp from '@/components/IconeApp.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import BotaoAcompanhar from '@/components/BotaoAcompanhar.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import OndeParei from '@/components/serie/OndeParei.vue'
import PlanoMaratona from '@/components/serie/PlanoMaratona.vue'
import { useMaratona } from '@/composables/useMaratona'
import FichaHero from '@/components/titulo/FichaHero.vue'
import DadosTitulo from '@/components/titulo/DadosTitulo.vue'
import AcaoLista from '@/components/titulo/AcaoLista.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import { useMediaQuery } from '@vueuse/core'
import Abas from '@/components/Abas.vue'
import AbaElenco from '@/components/titulo/AbaElenco.vue'
import AbaElencoCards from '@/components/titulo/AbaElencoCards.vue'
import TopoElenco from '@/components/titulo/TopoElenco.vue'
import AbaDetalhes from '@/components/titulo/AbaDetalhes.vue'
import AbaNovidades from '@/components/titulo/AbaNovidades.vue'
import { novidadesDoTitulo } from '@/utils/novidadesTitulo'
import ModaisDublagem from '@/components/titulo/ModaisDublagem.vue'
import AoVivoPluto from '@/components/titulo/AoVivoPluto.vue'
import AssistirDominioPublico from '@/components/titulo/AssistirDominioPublico.vue'
import AvaliacaoEstrelas from '@/components/AvaliacaoEstrelas.vue'
import { imagem, imagemFundo, SIZES_CENA, srcsetBanner } from '@/services/tmdb/imagens'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { temporadasParaAcompanhar } from '@/utils/inicio'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useConfigStore } from '@/stores/config'
import { abaInicialDoTitulo } from '@/utils/foco'
import { dadosDaSerie, dadosDoFilme, nomeDeArquivo, notasDosEpisodios } from '@/utils/cartaoCompartilhar'
import { useImportacaoAutomatica } from '@/composables/useImportacaoAutomatica'
import { useTitulo } from '@/composables/useTitulo'
import { useAcoesTitulo } from '@/composables/useAcoesTitulo'
import { pedirAvaliacao } from '@/composables/useMinhaAvaliacao'
import { estrelasComVirgula, notaEmEstrelas } from '@/utils/listaAvaliacoes'
import { useBannerTitulo } from '@/composables/useBannerTitulo'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useProgressoDaSerie } from '@/composables/useProgressoDaSerie'
import { useSeoDoTitulo } from '@/composables/useSeoDoTitulo'
import { useCartaoCompartilhar } from '@/composables/useCartaoCompartilhar'
import { useApagarDublagem } from '@/composables/useApagarDublagem'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { useLogoTitulo } from '@/composables/useLogoTitulo'
import { usaLogoNoTitulo } from '@/utils/aparencia'
import { comTransliteracao } from '@/utils/nomeLatino'
import AmbienteCena from '@/components/AmbienteCena.vue'
import { useRecentesStore } from '@/stores/recentes'
import { idDaPessoa } from '@/utils/pessoaLocal'
import LinhaDublagem from '@/components/banner/LinhaDublagem.vue'
const CompletudeDublagem = defineAsyncComponent(() => import('@/components/titulo/CompletudeDublagem.vue'))
const AlertaDublanet = defineAsyncComponent(() => import('@/components/titulo/AlertaDublanet.vue'))
// a aba Dubladores: só baixa quando alguém abre
const AbaDubladores = defineAsyncComponent(() => import('@/components/titulo/AbaDubladores.vue'))
import { linhaDaDublagem } from '@/utils/linhaDublagem'

/* modais que a maioria nunca abre: baixam no primeiro uso (useJaAbriu), não com a página */
const ModalCanalPluto = defineAsyncComponent(() => import('@/components/titulo/ModalCanalPluto.vue'))
const ModalLegendaClassico = defineAsyncComponent(() => import('@/components/titulo/ModalLegendaClassico.vue'))
const ModalEpisodiosPessoa = defineAsyncComponent(() => import('@/components/ModalEpisodiosPessoa.vue'))
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))
const DataVisto = defineAsyncComponent(() => import('@/components/DataVisto.vue')) // só quem viu o filme (traz o calendário)
const ModalMaratona = defineAsyncComponent(() => import('@/components/serie/ModalMaratona.vue'))
const ModalBannerLista = defineAsyncComponent(() => import('@/components/ModalBannerLista.vue'))

const router = useRouter()
const route = useRoute()
const avaliacoes = useAvaliacoesStore()
const conta = useContaStore()
const dublagens = useDublagensStore()

// o título (rota, TMDB, notas que chegam depois) e o progresso na série: composables próprios
const { chave, midia, erro, carregando, carregandoNotas, tentarDeNovo } = useTitulo()
// o índice das obras dubladas já no começo: com ele, a seção "Dubladores desta obra" aparece em
// esqueleto antes das vozes chegarem, em vez de entrar depois empurrando a aba (DubladoresDestaque)
useObrasDubladas().carregar()
// "Abertos por último" na Busca: também quem chega pelo link, e não só pelo cartão (ui.abrirDetalhes)
const recentes = useRecentesStore()
watch(() => (midia.value?.titulo ? midia.value.chave : null), (c) => { if (c) recentes.lembrarTitulo(midia.value) })
// o progresso na série e, começada, quanto falta (a dica da linha de progresso do banner)
const { temporadas, progressoPorTemporada, progressoSerie, vistosAnimado, pctAnimado, dicaProgresso, faltaProgresso } = useProgressoDaSerie(midia, chave)
// SEO: título de busca, description com as vozes e dados estruturados (composables/useSeoDoTitulo.js)
// a logo oficial no lugar do nome, quando há uma com o nome do Brasil que aparece no fundo escuro
// (quem escolheu "Texto" em Perfil → Aparência fica sempre com o nome escrito)
const config = useConfigStore() // foco (aba inicial) e aparência (nome do título)
const { logo, logoFalhou } = useLogoTitulo(midia, () => usaLogoNoTitulo(config.aparencia))
// aba na URL (?aba=elenco): voltar para a página reabre a mesma aba
// Guia de pais saiu (o TMDB quase nunca detalha): a classificação fica no topo e o guia do IMDb em "⋮ Mais"
// avaliações viraram seção no fim da aba Detalhes (não são mais aba)
// quem escolheu o foco na dublagem abre direto no Elenco, com as vozes (utils/foco.js)
const aba = useAbaNaUrl({ validas: ['detalhes', 'dubladores', 'elenco', 'novidades'], padrao: () => abaInicialDoTitulo(config.foco, { comDubladores: true }) })
// a página do elenco completo (rota 'elenco', /titulo/:tipo/:id/elenco): a mesma página, sem o topo nem as abas,
// com a lista de antes (AbaElenco: busca, categorias, estúdio, ações do admin)
const soElenco = computed(() => route.name === 'elenco')
/*
 * A aba mostrada: "Dubladores" pedida (o foco "dublagem", um link) num título sem dublagem cai no Elenco — a aba só
 * existe com dublagem (ABAS). Trocar de aba grava a escolha como antes.
 */
const temAbaDubladores = computed(() => ABAS.value.some((a) => a.id === 'dubladores'))
const abaMostrada = computed({
  get: () => (aba.value === 'dubladores' && !temAbaDubladores.value ? 'elenco' : aba.value),
  set: (v) => { aba.value = v },
})
const abaVista = computed(() => (soElenco.value ? 'elenco-completo' : abaMostrada.value))
// "← título": quem veio da aba Elenco volta pelo histórico (o voltar do celular não cai de novo aqui);
// quem chegou direto (link, recarga) troca esta página pela do título
const rotaDoTituloNoElenco = computed(() => ({ name: 'detalhes', params: { tipo: route.params.tipo, id: route.params.id }, query: { aba: 'elenco' } }))
const hrefDoTitulo = computed(() => router.resolve(rotaDoTituloNoElenco.value).href)
function voltarAoTitulo() {
  const anterior = String(window.history.state?.back || '')
  if (anterior.startsWith(`/titulo/${route.params.tipo}/${route.params.id}`) && !anterior.includes('/elenco')) router.back()
  else router.replace(rotaDoTituloNoElenco.value)
}
useSeoDoTitulo(midia, chave, soElenco)
// Novidades (trailers, temporadas, estreias, dublagem): só com o que a página já carregou (utils/novidadesTitulo.js)
const novidades = computed(() => novidadesDoTitulo({ midia: midia.value, atores: dublagens.dados?.[midia.value?.chave] }))
// a aba só aparece quando há o que contar
// a aba Dubladores (titulo/AbaDubladores.vue, 22/12/2026): o lugar da dublagem, só com dublagem cadastrada; o total é
// o mesmo "N vozes" do topo
const ABAS = computed(() => [
  { id: 'detalhes', rotulo: 'Detalhes' },
  ...(vozesDaObra.value.size || dublagens.vozesDe(chave.value).length ? [{ id: 'dubladores', rotulo: 'Dubladores', total: vozesDaObra.value.size || null }] : []),
  { id: 'elenco', rotulo: 'Elenco' },
  ...(novidades.value.length ? [{ id: 'novidades', rotulo: 'Novidades', total: novidades.value.length }] : []),
])
const abasTitulo = ref(null)

/* o banner (computador e tablet): a cena nítida e a ficha à direita; no celular, a galeria */
const telaLarga = useMediaQuery('(min-width: 561px)')
// a cena do topo: a que a pessoa escolheu (botão "Banner" no canto do topo, plano Cinéfilo) ou a do TMDB
const banner = reactive(useBannerTitulo(midia))
/* a galeria do celular: as cenas do título; enquanto os detalhes não chegam, só o banner (a
   primeira delas: a mesma imagem continua quando as outras chegam) */
const cenasDoTopo = computed(() => (banner.cenas.length ? banner.cenas : [banner.fundo].filter(Boolean)))
// "Mais detalhes" (ficha do banner): a aba Detalhes, rolando até ela
function abrirDetalhes() {
  aba.value = 'detalhes'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// "Avaliar" do topo: a caixa de avaliar fica na seção de avaliações, no fim da aba Detalhes
function abrirAvaliacao() {
  aba.value = 'detalhes'
  pedirAvaliacao()
}

// Faixa "Conheça os dubladores": vai para a aba Elenco e sobe até as abas
function abrirElencoDublado() {
  aba.value = 'elenco'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
// "Ver todos" dos dubladores (a aba Detalhes): a aba Dubladores
function abrirDubladores() {
  aba.value = 'dubladores'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const pessoaEpisodios = ref(null)

const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// admin ou editor (functions/editores.js): editam a dublagem desta página
const podeEditarDublagem = computed(() => ehAdmin.value || Boolean(conta.usuario?.editor))
// quem tem acesso (convite) e não edita sugere dublador/estúdio
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !podeEditarDublagem.value && conta.usuario?.anonimo === false)

/*
 * A imagem de compartilhar (components/ModalCartaoCompartilhar.vue). É o mesmo cartão do
 * episódio: o desenho não sabe de qual caso se trata, só recebe selo, linha e título
 * (utils/cartaoCompartilhar.js).
 *
 *   filme   selo = gênero, linha = ano e duração, e o bloco é a NOTA que a pessoa deu
 *   série   selo = gênero, linha = ano e temporadas, e os blocos são a MÉDIA das notas que
 *           ela deu aos episódios e o PROGRESSO — uma série não se avalia num ponto, se
 *           percorre, e é isso que o cartão dela tem para mostrar.
 *
 * Nada aqui consulta nada: cena, notas (localStorage), progresso e dublagem já estão na tela.
 */
const { cartaoAberto, dadosDoCartao, podeCompartilharCartao, dublagemDoCartao } = useCartaoCompartilhar(({ cor, perfil, dublagem }) => {
  const m = midia.value
  return m?.tipo === 'serie'
    ? dadosDaSerie({ serie: m, progresso: progressoSerie.value, notas: notasDosEpisodios(avaliacoes.dados, `${chave.value}:s`), dublagem, perfil, cor })
    : dadosDoFilme({ filme: m, avaliacao: m?.chave ? avaliacoes.obter(m.chave) : null, dublagem, perfil, cor })
}, {
  pronto: () => Boolean(midia.value?.completo),
  // o dublador do protagonista: o primeiro conhecido entre os 3 primeiros do elenco
  elenco: () => midia.value?.elenco,
  dubladoresDe: (pessoa) => dublagens.dubladoresDe(midia.value?.chave, pessoa?.id),
})
/* o plano de maratona (composables/useMaratona.js): o "⋮ Mais" cria, o cartão do plano edita */
const maratonaAberta = ref(false)
const maratonaDaSerie = useMaratona(() => midia.value)
const estadoMaratona = computed(() => {
  if (midia.value?.tipo !== 'serie' || !midia.value?.completo || !maratonaDaSerie.pode.value) return null
  return maratonaDaSerie.plano.value ? 'tem' : 'nova'
})
const descricaoDoCartao = computed(() => (midia.value?.tipo === 'serie'
  ? 'Seu progresso na série, a sua média nos episódios e quem dubla — numa imagem para postar.'
  : 'A sua nota, o que você achou e quem dublou — numa imagem para postar.'))
const nomeDoArquivoDoCartao = computed(() => nomeDeArquivo(midia.value?.titulo))

function abrirAtor(pessoa) {
  // o ator só do Must Watch (o TMDB não tem) não tem página própria
  if (!pessoa?.id || pessoa.soNoApp) return
  router.push({ name: 'ator', params: { id: pessoa.id } })
}

// dublagem da obra + importação automática da wiki (admin): composables/useImportacaoAutomatica
const { importandoAuto, situacaoAuto, importarAutomaticamente, importarDeTodasAsFontes } = useImportacaoAutomatica(midia, ehAdmin)

// modais de dublagem (ver, editar, sugerir, importar, estúdios em lote): components/titulo/ModaisDublagem
const modais = ref(null)

/*
 * Auditoria → "Páginas que mudaram na wiki" → Reimportar: chega com ?reimportar=<página> e abre o
 * Importar dublagem já nela, assim que o título e os modais estão prontos (o parâmetro sai da URL:
 * voltar para a página não reabre o modal).
 */
watch(() => [route.query.reimportar, midia.value?.completo, ehAdmin.value, modais.value], ([pagina, pronto, admin, m]) => {
  if (typeof pagina !== 'string' || !pagina || !pronto || !admin || !m) return
  const query = { ...route.query }
  delete query.reimportar
  router.replace({ query, hash: route.hash })
  m.abrir('importar', null, { pagina })
}, { immediate: true })

/* admin: apagar a dublagem do título (importação errada, dubladores inventados) */
const { apagandoDublagem, apagarDublagem } = useApagarDublagem(midia)

// com o nome do personagem na dublagem brasileira (os modais de dublagem dizem "como Ash Ketchum")
// + os atores só do Must Watch (a wiki lista, o TMDB não tem): stores/dublagens.js → atoresLocais
// a linha da dublagem no topo: estúdio(s), direção e quantas vozes (sem leitura a mais: o que a
// página já carregou da dublagem)
// as vozes do elenco (cada pessoa uma vez): o "N vozes" do topo e o total da aba Dubladores
const vozesDaObra = computed(() => {
  const vozes = new Map()
  const c = midia.value?.chave
  if (c) for (const ator of elencoCompleto.value) for (const d of dublagens.dubladoresDe(c, ator?.id)) vozes.set(idDaPessoa(d) || d.nome, d)
  return vozes
})
const linhaDublagem = computed(() => {
  const chave = midia.value?.chave
  if (!chave) return null
  const vozes = vozesDaObra.value
  return linhaDaDublagem({
    versoes: dublagens.fichaDe(chave)?.versoes || [],
    estudiosDasVozes: [...vozes.values()].flatMap((d) => [d.estudio, ...(d.estudios || []).map((e) => (typeof e === 'string' ? e : e?.nome))]).filter(Boolean),
    vozes: vozes.size,
  })
})
const elencoCompleto = computed(() => {
  const doTmdb = [...(midia.value?.elenco || []), ...(midia.value?.elencoSecundario || [])]
  return [...doTmdb, ...dublagens.atoresLocais(midia.value?.chave, doTmdb.map((p) => p.id))]
    .map((p) => dublagens.comPersonagemDublado(midia.value?.chave, p))
})
// episódios de um ator na série (o modal busca e organiza por temporada)
function abrirEpisodiosPessoa(pessoa) {
  if (midia.value?.tipo !== 'serie' || !pessoa?.id || !pessoa?.episodios) return
  pessoaEpisodios.value = pessoa
}

// volta se veio de outra tela do app; chegou por link de fora, vai para '/' (utils/navegacao.js)
// chegou por link de fora: a Início (visitante, que não tem a Início, vai para os Dubladores)
const voltar = () => voltarOu(router, conta.acesso ? '/' : '/dubladores')

/*
 * Acompanhar (sininho, BotaoAcompanhar): sempre à vista — no canto do pôster (computador) e na linha
 * de ações no celular (lá o pôster não aparece; o Compartilhar fica na barra do topo). Em série com
 * temporada por vir, pergunta: a série inteira ou só aquela temporada.
 */
const temporadasAcompanhaveis = computed(() => temporadasParaAcompanhar(midia.value))
/*
 * As ações (Lista, Assistido, Avaliar, Compartilhar e o "⋮ Mais"): composables/useAcoesTitulo.js.
 * O cartão de imagem (useCartaoCompartilhar, acima): o "Mais" só precisa saber se ele existe e como abri-lo.
 */
const {
  naLista,
  visto, notaPessoal, avaliacaoAtual, marcandoComo, clicarAssistido, confirmarNota, quandoVisto, vezesVisto, mudarDataVisto,
  pausada,
  vendoMaisAcoes, maisAcoes, maisAtivo, escolherMaisAcao, editandoPluto, versaoPluto, editandoLegenda,
  compartilhar,
} = useAcoesTitulo(midia, {
  podeGerarImagem: podeCompartilharCartao,
  abrirImagem: () => { cartaoAberto.value = true },
  maratona: estadoMaratona,
  abrirMaratona: () => { maratonaAberta.value = true },
})
// os modais preguiçosos (lá em cima) entram na página na primeira vez que abrem
const montarEpisodios = useJaAbriu(pessoaEpisodios)
const montarCartao = useJaAbriu(cartaoAberto)
const montarMaratona = useJaAbriu(maratonaAberta)
const montarPluto = useJaAbriu(editandoPluto)
const montarLegenda = useJaAbriu(editandoLegenda)
</script>

<template>
  <div class="detalhes-page">
    <!-- o tom da obra na página inteira: a cena do topo, desfocada, atrás de tudo -->
    <AmbienteCena :cena="banner.fundo" />
    <BarraFlutuante
      :titulo="midia?.titulo"
      titulo-fallback="Detalhes"
      top="calc(var(--nav-stack-offset) + 14px)"
      margem-top="14px"
      tamanho-titulo="13px"
      transicao-top
      so-celular
      logo
      :compartilhar-desabilitado="!midia"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <ErroCarregar v-if="erro && !midia" class="detalhe-erro" :tipo="erro" o-que="o título" @tentar="tentarDeNovo" @voltar="voltar" />

    <!-- o elenco aberto pelo link direto, antes de qualquer dado do título: o topo e o esqueleto -->
    <div v-else-if="soElenco && !midia" class="conteudo">
      <TopoElenco :href="hrefDoTitulo" @voltar="voltarAoTitulo" />
      <div class="carregando" aria-busy="true">
        <div class="esqueleto linha" style="width: 90%"></div>
        <div class="esqueleto linha" style="width: 75%"></div>
        <div class="esqueleto linha" style="width: 60%"></div>
      </div>
    </div>

    <template v-else-if="midia">
      <!-- o banner: a cena de ponta a ponta (computador) ou a galeria (celular), com o título,
           as notas, as ações e a sinopse por cima; a ficha no canto direito (computador) -->
      <section v-if="!soElenco" class="hero hero-topo hero-pagina hero-celular hero-banner hero-titulo">
        <!-- o borrão da cena, na hora; a nítida surge por cima quando chega (assets/components/_surgir.scss) -->
        <img v-if="banner.fundo" :key="`borrao${banner.fundo}`" class="hero-borrao borrao" :src="imagem(banner.fundo, 'c')" alt="" aria-hidden="true" />
        <!-- computador e tablet: a cena nítida, na resolução da tela (o fundo desfocado ficou só no celular) -->
        <img
          v-if="telaLarga && banner.fundo"
          :key="banner.fundo"
          v-surgir
          class="hero-cena"
          :src="imagemFundo(banner.fundo)"
          :srcset="srcsetBanner(banner.fundo)"
          :sizes="SIZES_CENA"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <!-- celular: cenas deslizando para o lado (a primeira é o banner) -->
        <HeroGaleria :cenas="cenasDoTopo" :titulo="midia.titulo" :minimo="1" />
        <div class="hero-overlay" aria-hidden="true"></div>
        <!-- trocar o banner: no canto de cima, à direita. Sem o plano, tocar abre o modal do plano -->
        <button
          v-if="midia.completo && conta.acesso"
          type="button"
          class="btn-secundario pequeno trocar-banner d-inline-flex align-center gap-sx"
          :title="banner.escolhido ? 'Banner trocado — escolher outro' : 'Trocar o banner'"
          aria-label="Trocar o banner"
          @click="banner.abrir()"
        >
          <IconeApp nome="imagem" /><span class="rotulo-banner">Banner</span>
        </button>

        <div class="hero-inner">
          <div class="hero-info">
            <!-- computador: o voltar fica aqui, em cima do título (a barra flutuante é só do celular) -->
            <button v-if="telaLarga" class="banner-voltar" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <span class="d-inline-flex flex-wrap align-center gap-sx">
              <!-- no computador, as temporadas na linha de dados já dizem que é série -->
              <span v-if="!telaLarga" class="tipo-label">{{ midia.tipo === 'serie' ? 'Série' : 'Filme' }}</span>
              <!-- passando agora num canal da Pluto TV -->
              <AoVivoPluto v-if="midia.titulo" :midia="midia" :versao="versaoPluto" />
              <!-- clássico em domínio público: toca aqui, pelo Internet Archive -->
              <AssistirDominioPublico v-if="midia.titulo" :midia="midia" />
            </span>
            <h1 class="titulo-pagina" :class="{ 'com-logo': logo, 'titulo-longo': !logo && (midia.titulo || '').length > 40 }">
              <!-- com a logo, o nome continua escrito por cima dela, transparente: dá para selecionar e
                   copiar (e o leitor de tela lê o texto; por isso a imagem vai sem alt) -->
              <span v-if="logo" class="logo-com-texto">
                <img class="logo-titulo" :src="imagem(logo, 'g')" alt="" @error="logoFalhou" />
                <span class="texto-da-logo">{{ midia.titulo }}</span>
              </span>
              <template v-else>{{ midia.titulo }}</template>
            </h1>
            <p
              v-if="!telaLarga && midia.tituloOriginal && midia.tituloOriginal !== midia.titulo"
              class="original"
            >
              {{ comTransliteracao(midia.tituloOriginal) }}
            </p>
            <p v-if="midia.generos?.length" class="generos">{{ midia.generos.slice(0, 4).join(', ') }}</p>

            <!-- uma linha só: classificação, ano, temporadas (ou duração) e as notas -->
            <DadosTitulo :midia="midia" :carregando="carregandoNotas" />
            <!-- a dublagem à vista: estúdio, direção e vozes (utils/linhaDublagem.js) -->
            <LinhaDublagem :linha="linhaDublagem" @ver-vozes="abrirDubladores" />
            <!-- admin: o quanto a dublagem está completa e o DubLanet (utils/completudeDublagem.js) -->
            <CompletudeDublagem v-if="ehAdmin && midia?.completo" :midia="midia" @importar-dublanet="(tid) => modais?.abrir('importar', null, { dublanet: tid })" />

          </div>

          <!-- progresso e ações: fora do bloco do título para ocupar a largura toda no celular -->
          <div class="hero-extra">
            <!-- progresso na série, numa linha; embaixo, discreto, quanto falta (e o ritmo); e o próximo episódio -->
            <ProgressoBanner
              v-if="midia.tipo === 'serie' && midia.completo"
              :vistos="progressoSerie.vistos ? vistosAnimado : 0"
              :total="progressoSerie.lancados"
              :pct="progressoSerie.pct"
              :pct-animado="pctAnimado"
              :dica="dicaProgresso"
              :falta="faltaProgresso"
              :proximo="midia.proximoEpisodio"
            />

            <!-- ações discretas: ícone redondo + rótulo -->
            <!-- ações: Lista · Assistido · Avaliar · Acompanhar/Compartilhar · ⋮ (Imagem, IMDb, Letterboxd… no modal) -->
            <div class="hero-actions linha-acoes">
              <AcaoLista :midia="midia" :ativa="naLista" />
              <AcaoIcone
                rotulo="Assistido"
                :ativa="Boolean(visto)"
                :titulo="visto ? 'Tocar de novo tira dos Assistidos' : 'Marcar como assistido e dar uma nota'"
                @click="clicarAssistido"
              ><IconeApp nome="visto-circulo" /></AcaoIcone>
              <AcaoIcone
                :rotulo="avaliacaoAtual ? `Nota ${estrelasComVirgula(notaEmEstrelas(avaliacaoAtual.nota))}` : 'Avaliar'"
                :ativa="Boolean(avaliacaoAtual)"
                :titulo="avaliacaoAtual ? 'Editar sua avaliação' : 'Avaliar e escrever uma análise'"
                @click="abrirAvaliacao()"
              ><IconeApp nome="estrela" /></AcaoIcone>
              <!-- o sininho (o pôster, onde ele ficava, saiu do banner). No celular, no lugar do
                   "Compartilhar" (que está na barra do topo) — 6 ações não cabem numa linha -->
              <BotaoAcompanhar
                estilo="acao"
                :midia="midia"
                :temporadas="temporadasAcompanhaveis"
              />
              <AcaoIcone class="so-computador" rotulo="Compartilhar" @click="compartilhar">
                <IconeApp nome="compartilhar" />
              </AcaoIcone>
              <AcaoIcone
                v-if="maisAcoes.length"
                :rotulo="pausada ? 'Pausada' : 'Mais'"
                :ativa="maisAtivo"
                :titulo="pausada ? 'Série pausada — mais opções' : 'Gerar imagem, ver no IMDb…'"
                @click="vendoMaisAcoes = true"
              >
                <IconeApp nome="mais-vertical-fino" />
              </AcaoIcone>
            </div>
            <!-- filme visto: quando (um toque muda o dia) -->
            <DataVisto v-if="midia.tipo === 'filme' && visto" class="m-t-sx" :quando="quandoVisto" :vezes="vezesVisto" :antes="visto === 'antes'" @mudar="mudarDataVisto" />

            <!-- a sinopse: três linhas e "Mostrar mais" -->
            <SinopseBanner :texto="midia.sinopse || ''" :idioma="midia.sinopseIdioma || ''" :lingua="midia.sinopseLingua || null" />
          </div>

          <FichaHero v-if="telaLarga && midia.completo" class="hero-ficha" :midia="midia" @mais="abrirDetalhes" />
        </div>
      </section>

      <div class="conteudo">
        <!-- a página do elenco completo: o topo aparece já no carregamento (components/titulo/TopoElenco.vue) -->
        <TopoElenco v-if="soElenco" :titulo="midia.titulo" :href="hrefDoTitulo" @voltar="voltarAoTitulo" />
        <div v-if="carregando" class="carregando">
          <div class="esqueleto linha" style="width: 90%"></div>
          <div class="esqueleto linha" style="width: 75%"></div>
          <div class="esqueleto linha" style="width: 60%"></div>
        </div>

        <template v-else-if="midia.completo">
          <!-- o plano de maratona desta série: o que ver hoje e até quando (só com plano) -->
          <PlanoMaratona v-if="!soElenco && midia.tipo === 'serie'" class="m-b-md" :midia="midia" @editar="maratonaAberta = true" />
          <!-- voltando à série depois de um tempo: os últimos que você viu e quem é quem -->
          <OndeParei v-if="!soElenco && midia.tipo === 'serie'" class="m-b-md" :serie-id="midia.id" :serie-chave="chave" com-continuar />
          <!-- admin: o DubLanet traz outro dublador para quem já tem voz (o lote anota) -->
          <AlertaDublanet v-if="ehAdmin && !soElenco" :chave="chave" :midia="midia" :elenco="elencoCompleto" @importar-dublanet="(tid) => modais?.abrir('importar', null, { dublanet: tid })" />
          <div ref="abasTitulo" class="ancora-abas" aria-hidden="true"></div>
          <Abas v-if="!soElenco" v-model="abaMostrada" :abas="ABAS" variante="capsula" rotulo="Detalhes do título" />

          <AbaDetalhes
            v-if="abaVista === 'detalhes' || (abaVista === 'novidades' && !novidades.length)"
            :midia="midia"
            :eh-admin="ehAdmin"
            :pode-editar="podeEditarDublagem"
            :elenco-completo="elencoCompleto"
            :temporadas="temporadas"
            :progresso-por-temporada="progressoPorTemporada"
            :importando-auto="importandoAuto"
            :situacao-auto="situacaoAuto"
            :visto="visto"
            :nota-pessoal="notaPessoal"
            @importar="modais?.abrir('importar')"
            @ver-dublados="abrirDubladores"
          />

          <AbaDubladores v-else-if="abaVista === 'dubladores'" :key="`dub-${midia.chave}`" :midia="midia" :eh-admin="ehAdmin" />

          <AbaNovidades
            v-else-if="abaVista === 'novidades' && novidades.length"
            :midia="midia"
            :novidades="novidades"
            @ver-elenco="abrirElencoDublado"
          />

          <!-- a aba Elenco: os destaques em cards (o carrossel de 20) e, embaixo, a lista inteira de sempre (os estúdios,
               as categorias, a busca, as ações do admin); a página /titulo/…/elenco (dos links do admin) é só a lista -->
          <template v-else-if="abaVista === 'elenco' || abaVista === 'elenco-completo'">
          <AbaElencoCards
            v-if="abaVista === 'elenco'"
            :key="`cards-${midia.chave}`"
            :midia="midia"
            :eh-admin="ehAdmin"
            :pode-editar="podeEditarDublagem"
            :pode-sugerir="podeSugerir"
            @abrir-ator="abrirAtor"
            @ver-dubladores="(ator) => modais?.abrir('vendo', ator, {})"
            @editar-dubladores="modais?.abrir('editar', $event)"
            @sugerir="modais?.abrir('sugerir', $event)"
            @episodios="abrirEpisodiosPessoa"
          />

          <AbaElenco
            :key="midia.chave"
            :midia="midia"
            :eh-admin="ehAdmin"
            :pode-editar="podeEditarDublagem"
            :pode-sugerir="podeSugerir"
            :situacao-auto="situacaoAuto"
            :apagando-dublagem="apagandoDublagem"
            @abrir-ator="abrirAtor"
            @ver-dubladores="(ator, estudio, papel) => modais?.abrir('vendo', ator, { estudio, papel })"
            @editar-dubladores="modais?.abrir('editar', $event)"
            @sugerir="modais?.abrir('sugerir', $event)"
            @episodios="abrirEpisodiosPessoa"
            @importar="modais?.abrir('importar')"
            @estudios-lote="modais?.abrir('estudios')"
            @apagar="apagarDublagem"
            @auto-importar="importarAutomaticamente(midia)"
            @todas-fontes="importarDeTodasAsFontes(midia)"
          />
          </template>

        </template>
      </div>
    </template>
  </div>

  <!-- episódios de um ator na série: o mesmo modal da página da pessoa -->
  <ModalEpisodiosPessoa
    v-if="montarEpisodios"
    :aberto="Boolean(pessoaEpisodios)"
    :serie-id="midia?.id ?? null"
    :temporadas="(midia?.temporadasDetalhes || []).map((t) => t.numero)"
    :titulo-serie="midia?.titulo ?? ''"
    :pessoa="pessoaEpisodios ? { id: pessoaEpisodios.id, nome: pessoaEpisodios.nome, personagem: pessoaEpisodios.personagem } : null"
    @fechar="pessoaEpisodios = null"
  />

  <AvaliacaoEstrelas
    :aberto="Boolean(marcandoComo)"
    :titulo="midia?.titulo ?? ''"
    escolher-quando
    @confirmar="confirmarNota"
    @fechar="marcandoComo = null"
  />

  <ModalAcoes
    :aberto="vendoMaisAcoes"
    :titulo="midia?.titulo || ''"
    subtitulo="Mais ações"
    :opcoes="maisAcoes"
    @escolher="escolherMaisAcao"
    @fechar="vendoMaisAcoes = false"
  />

  <ModaisDublagem ref="modais" :midia="midia" :elenco-completo="elencoCompleto" />

  <ModalMaratona v-if="montarMaratona && midia" :aberto="maratonaAberta" :midia="midia" @fechar="maratonaAberta = false" />
  <ModalCartaoCompartilhar
    v-if="montarCartao"
    :aberto="cartaoAberto"
    :dados="dadosDoCartao"
    :cena-url="banner.fundo ? imagemFundo(banner.fundo) : null"
    :poster-url="midia?.poster ? imagem(midia.poster, 'g') : null"
    :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
    :nome-do-arquivo="nomeDoArquivoDoCartao"
    :descricao="descricaoDoCartao"
    @fechar="cartaoAberto = false"
  />
  <ModalCanalPluto v-if="ehAdmin && montarPluto" :aberto="editandoPluto" :midia="midia" @salvo="versaoPluto++" @fechar="editandoPluto = false" />
  <ModalBannerLista
    v-if="banner.montado"
    :aberto="banner.aberto"
    :cenas="banner.opcoes"
    :carregando="banner.carregando"
    :escolhido="banner.escolhido"
    titulo="Banner do título"
    :descricao="`A cena que fica no topo de ${midia?.titulo || 'este título'}. Só você vê, em todos os seus aparelhos.`"
    rotulo-auto="A cena do TMDB"
    vazio="O TMDB ainda não tem outras cenas deste título."
    @escolher="banner.escolher"
    @fechar="banner.aberto = false"
  />
  <ModalLegendaClassico v-if="ehAdmin && montarLegenda" :aberto="editandoLegenda" :midia="midia" @fechar="editandoLegenda = false" />
</template>

<style scoped>
.detalhes-page {
  min-height: 100vh;
  padding-bottom: 32px;
}
/*
 * O banner: o visual comum (cena de ponta a ponta, véu, largura, ações só com ícone, sinopse e
 * progresso) é global, igual ao da temporada (assets/components/_hero-banner.scss). Aqui, só o
 * que é desta página: a ficha à direita, os gêneros, os dados com as notas e o celular.
 */
.hero-overlay {
  position: absolute;
  inset: 0;
  z-index: -2;
}
@media (min-width: 561px) {
  section.hero.hero-banner.hero-titulo .hero-inner { grid-template-columns: minmax(0, 1fr) 320px; column-gap: 48px; }
}
.hero-titulo .hero-info,
.hero-titulo .hero-extra { grid-column: 1; }
.hero-ficha { grid-column: 2; grid-row: 1 / span 2; align-self: end; }
.generos { margin: 0 0 8px; color: var(--cream); font-size: 0.875rem; font-weight: 600; }
/* "Banner": no canto de cima, à direita, logo abaixo do menu (computador) ou da barra (celular) */
.trocar-banner {
  position: absolute; z-index: 3;
  top: calc(var(--topo-pagina) + 16px);
  right: max(var(--margem-lateral), calc((100% - var(--largura-conteudo)) / 2));
  background: rgba(var(--ink-rgb), 0.55);
  backdrop-filter: blur(8px);
}
.trocar-banner svg { width: 16px; height: 16px; }
@media (max-width: 560px) {
  /* celular: só o ícone, redondo como o voltar e o compartilhar, embaixo do compartilhar */
  .trocar-banner { top: 72px; right: 16px; width: 40px; height: 40px; padding: 0; justify-content: center; border-radius: 50%; }
  .trocar-banner .rotulo-banner { display: none; }
}
/* progresso, ações e sinopse: embaixo do título */
.hero-extra { max-width: 640px; align-self: start; }
.hero-info { align-self: end; }
/* "Compartilhar" só no computador (no celular ele está na barra do topo) */
@media (max-width: 560px) {
  .hero-actions .so-computador { display: none; }
}
.hero-info {
  max-width: 720px;
  padding-bottom: 4px;
}
.tipo-label {
  display: inline-flex;
  padding: 4px 8px;
  border-radius: var(--raio-pilula);
  color: var(--teal);
  border: 1px solid rgba(var(--teal-rgb), 0.36);
  background: rgba(var(--ink-rgb), 0.34);
  font-size: var(--texto-min);
  font-weight: 800;
  letter-spacing: 0.15em;
  text-transform: uppercase;
}
h1 {
  font-family: var(--display);
  font-size: clamp(2rem, 5vw, 4.2rem);
  line-height: 0.98;
  margin: 16px 0 8px;
}
/* logo: no lugar do nome, do tamanho de um título de duas linhas (no celular: _hero-celular.scss) */
h1.com-logo { line-height: 0; }
.logo-titulo {
  display: block; width: auto; max-width: min(100%, 480px); height: auto; max-height: 160px;
  object-fit: contain; object-position: left bottom; filter: drop-shadow(0 8px 24px rgba(0, 0, 0, 0.55));
  animation: surgir-logo 0.35s ease both;
}
@keyframes surgir-logo { from { opacity: 0; } }
/* o nome escrito sobre a logo: invisível, mas selecionável (arrastar ou tocar duas vezes copia o nome) */
.logo-com-texto { position: relative; display: inline-block; max-width: 100%; vertical-align: bottom; }
.logo-com-texto .logo-titulo { user-select: none; -webkit-user-drag: none; }
.texto-da-logo {
  position: absolute; inset: 0; display: flex; align-items: center;
  color: transparent; font-size: 2rem; line-height: 1.1; overflow: hidden; overflow-wrap: anywhere;
  user-select: text; cursor: text;
}
.texto-da-logo::selection { color: transparent; background: rgba(var(--selecao-rgb), 0.35); }
/* celular: o topo é centralizado (_hero-celular.scss), a logo também */
@media (max-width: 560px) {
  .logo-titulo { max-width: min(100%, 280px); max-height: 80px; margin-inline: auto; object-position: center bottom; }
  .texto-da-logo { justify-content: center; font-size: 1.25rem; text-align: center; }
}
.original {
  color: var(--muted);
  font-size: 0.75rem;
  font-style: italic;
  margin: 0 0 16px;
}
/* o conteúdo embaixo do banner, na mesma largura dele (a da Início) */
.conteudo {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: -4px auto 0;
}
.carregando { padding: 32px 8px; }
.carregando .linha { height: 15px; border-radius: var(--raio-sx); margin: 0 auto 8px; }
.ancora-abas { scroll-margin-top: calc(var(--nav-stack-offset) + 72px); }

/* tablet: uma coluna, a ficha some (ela está na aba Detalhes) */
@media (max-width: 760px) {
  section.hero.hero-banner.hero-titulo .hero-inner { grid-template-columns: minmax(0, 1fr); }
  .hero-ficha { display: none; }
  .hero-actions { justify-content: flex-start; }
}
/* celular: o topo compartilhado (_hero-celular.scss) cuida do resto; aqui só a sinopse e o espaço */
@media (max-width: 560px) {
  .hero.hero-titulo { min-height: 0; display: block; padding: max(96px, 34vw) 16px 8px; }
  .generos { font-size: 0.75rem; }
}
</style>
