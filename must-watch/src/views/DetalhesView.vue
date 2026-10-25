<script setup>
import { voltarOu } from '@/utils/navegacao'
import { seoMidia, seoNaoEncontrado } from '@/utils/seo'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, defineAsyncComponent, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BotaoLista from '@/components/BotaoLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import BotaoAcompanhar from '@/components/BotaoAcompanhar.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import FichaHero from '@/components/titulo/FichaHero.vue'
import { useMediaQuery } from '@vueuse/core'
import Abas from '@/components/Abas.vue'
import AbaElenco from '@/components/titulo/AbaElenco.vue'
import AbaDetalhes from '@/components/titulo/AbaDetalhes.vue'
import AbaNovidades from '@/components/titulo/AbaNovidades.vue'
import { novidadesDoTitulo } from '@/utils/novidadesTitulo'
import ModaisDublagem from '@/components/titulo/ModaisDublagem.vue'
import AoVivoPluto from '@/components/titulo/AoVivoPluto.vue'
import AssistirDominioPublico from '@/components/titulo/AssistirDominioPublico.vue'
import AvaliacaoEstrelas from '@/components/AvaliacaoEstrelas.vue'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'
import { imagem, imagemFundo, srcsetBanner } from '@/services/tmdb/imagens'
import { rotuloEstreia, codigoEpisodio } from '@/utils/midia'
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
import { useProgressoDaSerie } from '@/composables/useProgressoDaSerie'
import { corMetacritic, metaDoTitulo } from '@/utils/titulo'
import { useCartaoCompartilhar } from '@/composables/useCartaoCompartilhar'
import { useApagarDublagem } from '@/composables/useApagarDublagem'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { useLogoTitulo } from '@/composables/useLogoTitulo'
import { useHistoricoStore } from '@/stores/historico'
import { episodiosDaSerieEm } from '@/utils/historico'
import { quantoFalta, textoQuantoFalta } from '@/utils/quantoFalta'
import { usaLogoNoTitulo } from '@/utils/aparencia'
import { rotuloCreditos } from '@/utils/cenasCreditos'

/* modais que a maioria nunca abre: baixam no primeiro uso (useJaAbriu), não com a página */
const ModalCanalPluto = defineAsyncComponent(() => import('@/components/titulo/ModalCanalPluto.vue'))
const ModalLegendaClassico = defineAsyncComponent(() => import('@/components/titulo/ModalLegendaClassico.vue'))
const ModalEpisodiosPessoa = defineAsyncComponent(() => import('@/components/ModalEpisodiosPessoa.vue'))
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))

const router = useRouter()
const route = useRoute()
const avaliacoes = useAvaliacoesStore()
const conta = useContaStore()
const dublagens = useDublagensStore()

// o título (rota, TMDB, notas que chegam depois) e o progresso na série: composables próprios
const { chave, midia, erro, carregando, carregandoNotas } = useTitulo()
const { temporadas, progressoPorTemporada, progressoSerie, vistosAnimado, pctAnimado } = useProgressoDaSerie(midia, chave)
const meta = computed(() => metaDoTitulo(midia.value, { curto: true }))
// "tem cena pós-créditos?" (palavras-chave do TMDB, utils/cenasCreditos.js)
const creditos = computed(() => rotuloCreditos(midia.value?.cenasCreditos))
/*
 * SEO (utils/seo.js): título de busca ("Duna (2021): dubladores, elenco e onde assistir"), a
 * description com as primeiras vozes do elenco quando a dublagem chega e os dados estruturados.
 * Título que não carregou: noindex.
 */
const vozesSeo = computed(() => (midia.value?.elenco || []).slice(0, 8)
  .map((a) => ({ dublador: dublagens.dubladoresDe(chave.value, a.id)[0]?.nome, personagem: a.personagem }))
  .filter((v) => v.dublador))
watchEffect(() => {
  if (midia.value) seoMidia(midia.value, vozesSeo.value)
  else if (erro.value) seoNaoEncontrado('Título não encontrado')
})
/* série começada: "Faltam 14 episódios · ~10h" e, com ritmo, quando termina (utils/quantoFalta.js) */
const historico = useHistoricoStore()
const falta = computed(() => {
  const p = progressoSerie.value
  if (midia.value?.tipo !== 'serie' || !p?.vistos) return null
  const mapa = historico.episodiosVistos || {}
  const vistosEm = episodiosDaSerieEm(mapa, chave.value).map((k) => Number(typeof mapa[k] === 'number' ? mapa[k] : mapa[k]?.quando || 0))
  return textoQuantoFalta(quantoFalta({ lancados: p.lancados, vistos: p.vistos, duracao: midia.value.duracao, vistosEm }))
})
// no banner, quanto falta e o ritmo viram a dica da linha de progresso (eram duas linhas de texto)
const dicaProgresso = computed(() => [falta.value?.linha, falta.value?.ritmo].filter(Boolean).join(' · '))
// a logo oficial no lugar do nome, quando há uma com o nome do Brasil que aparece no fundo escuro
// (quem escolheu "Texto" em Perfil → Aparência fica sempre com o nome escrito)
const config = useConfigStore() // foco (aba inicial) e aparência (nome do título)
const { logo, logoFalhou } = useLogoTitulo(midia, () => usaLogoNoTitulo(config.aparencia))
// aba na URL (?aba=elenco): voltar para a página reabre a mesma aba
// Guia de pais saiu (o TMDB quase nunca detalha): a classificação fica no topo e o guia do IMDb em "⋮ Mais"
// avaliações viraram seção no fim da aba Detalhes (não são mais aba)
// quem escolheu o foco na dublagem abre direto no Elenco, com as vozes (utils/foco.js)
const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco', 'novidades'], padrao: () => abaInicialDoTitulo(config.foco) })
// Novidades (trailers, temporadas, estreias, dublagem): só com o que a página já carregou (utils/novidadesTitulo.js)
const novidades = computed(() => novidadesDoTitulo({ midia: midia.value, atores: dublagens.dados?.[midia.value?.chave] }))
// a aba só aparece quando há o que contar
const ABAS = computed(() => [
  { id: 'detalhes', rotulo: 'Detalhes' },
  { id: 'elenco', rotulo: 'Elenco' },
  ...(novidades.value.length ? [{ id: 'novidades', rotulo: 'Novidades', total: novidades.value.length }] : []),
])
const abasTitulo = ref(null)

/* o banner (computador e tablet): a cena nítida e a ficha à direita; no celular, a galeria */
const telaLarga = useMediaQuery('(min-width: 561px)')
const sinopseAberta = ref(false)
watch(() => midia.value?.chave, () => { sinopseAberta.value = false })
// "Mais detalhes" (ficha do banner): a aba Detalhes, rolando até ela
function abrirDetalhes() {
  aba.value = 'detalhes'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Faixa "Conheça os dubladores": vai para a aba Elenco e sobe até as abas
function abrirElencoDublado() {
  aba.value = 'elenco'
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
const descricaoDoCartao = computed(() => (midia.value?.tipo === 'serie'
  ? 'Seu progresso na série, a sua média nos episódios e quem dubla — numa imagem para postar.'
  : 'A sua nota, o que você achou e quem dublou — numa imagem para postar.'))
const nomeDoArquivoDoCartao = computed(() => nomeDeArquivo(midia.value?.titulo))

function abrirAtor(pessoa) {
  if (!pessoa?.id) return
  router.push({ name: 'ator', params: { id: pessoa.id } })
}


// dublagem da obra + importação automática da wiki (admin): composables/useImportacaoAutomatica
const { importandoAuto, situacaoAuto, importarAutomaticamente } = useImportacaoAutomatica(midia, ehAdmin)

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

const elencoCompleto = computed(() => [...(midia.value?.elenco || []), ...(midia.value?.elencoSecundario || [])])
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
  visto, notaPessoal, avaliacaoAtual, marcandoComo, clicarAssistido, confirmarNota,
  painelAvaliacoes, abrirAvaliacao,
  pausada,
  vendoMaisAcoes, maisAcoes, maisAtivo, escolherMaisAcao, editandoPluto, versaoPluto, editandoLegenda,
  compartilhar,
} = useAcoesTitulo(midia, { podeGerarImagem: podeCompartilharCartao, abrirImagem: () => { cartaoAberto.value = true } })
// os modais preguiçosos (lá em cima) entram na página na primeira vez que abrem
const montarEpisodios = useJaAbriu(pessoaEpisodios)
const montarCartao = useJaAbriu(cartaoAberto)
const montarPluto = useJaAbriu(editandoPluto)
const montarLegenda = useJaAbriu(editandoLegenda)

// outro título: as listas de Direção/Roteiro voltam a mostrar só 5 nomes
</script>

<template>
  <div class="detalhes-page">
    <BarraFlutuante
      :titulo="midia?.titulo"
      titulo-fallback="Detalhes"
      top="calc(var(--nav-stack-offset) + 14px)"
      margem-top="14px"
      raio="18px"
      tamanho-titulo="13px"
      transicao-top
      so-celular
      :compartilhar-desabilitado="!midia"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <EstadoVazio
      v-if="erro && !midia"
      class="detalhe-erro"
      titulo="Não deu para carregar"
      texto="Volte e tente abrir o título novamente.">
      <button class="btn contorno radius-md smaller" @click="voltar">Voltar</button>
    </EstadoVazio>

    <template v-else-if="midia">
      <!-- o banner: a cena de ponta a ponta (computador) ou a galeria (celular), com o título,
           as notas, as ações e a sinopse por cima; a ficha no canto direito (computador) -->
      <section
        class="hero hero-topo hero-pagina hero-celular hero-titulo"
        :style="midia.fundo && !telaLarga ? { '--backdrop': `url(${imagemFundo(midia.fundo)})` } : undefined"
      >
        <div class="hero-backdrop" :class="{ 'com-galeria': midia.cenas?.length > 1 }" aria-hidden="true"></div>
        <!-- computador e tablet: a cena nítida, na resolução da tela (o fundo desfocado ficou só no celular) -->
        <img
          v-if="telaLarga && midia.fundo"
          class="hero-cena"
          :src="imagemFundo(midia.fundo)"
          :srcset="srcsetBanner(midia.fundo)"
          sizes="max(100vw, 107vh)"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <!-- celular: cenas deslizando para o lado (a primeira é o banner) -->
        <HeroGaleria :cenas="midia.cenas || []" :titulo="midia.titulo" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="hero-info">
            <!-- computador: o voltar fica aqui, em cima do título (a barra flutuante é só do celular) -->
            <button v-if="telaLarga" class="voltar d-flex align-center gap-sx p-0" type="button" @click="voltar">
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
              <img v-if="logo" class="logo-titulo" :src="imagem(logo, 'g')" :alt="midia.titulo" @error="logoFalhou" />
              <template v-else>{{ midia.titulo }}</template>
            </h1>
            <p
              v-if="!telaLarga && midia.tituloOriginal && midia.tituloOriginal !== midia.titulo"
              class="original"
            >
              {{ midia.tituloOriginal }}
            </p>
            <p v-if="midia.generos?.length" class="generos">{{ midia.generos.slice(0, 4).join(', ') }}</p>

            <!-- uma linha só: classificação, ano, temporadas (ou duração) e as notas -->
            <div class="dados d-flex flex-wrap align-center">
            <div class="hero-meta">
              <span v-if="midia.classificacao" class="classif">{{ midia.classificacao.codigo }}</span>
              <span v-for="item in meta" :key="item">{{ item }}</span>
              <span v-if="creditos" class="pos-creditos d-inline-flex align-center gap-sx" :title="creditos.longo" :aria-label="creditos.longo">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v10H4z" /><path d="M8 7l2-3M14 7l2-3" /><path d="M10 10.5v3l2.6-1.5z" /></svg>
                {{ creditos.curto }}
              </span>
            </div>

            <!-- notas numa linha discreta abaixo do título: ícone da fonte + número.
                 Enquanto os detalhes completos não chegam, uma linha fina de esqueleto (mesma altura). -->
            <div v-if="carregandoNotas" class="notas-linha" aria-busy="true" aria-label="Carregando notas">
              <span v-for="n in 3" :key="n" class="esqueleto nota-esq"></span>
            </div>
            <div v-else-if="midia.notaImdb || midia.nota || midia.rottenTomatoes != null || midia.metacritic != null" class="notas-linha">
              <span
                v-if="midia.notaImdb"
                class="nota-item"
                :title="midia.votosImdb ? `IMDb: ${midia.votosImdb.toLocaleString('pt-BR')} votos` : 'IMDb'"
              >
                <svg class="logo-nota" viewBox="0 0 32 16" aria-label="IMDb"><rect width="32" height="16" rx="3" fill="#f5c518" /><text x="16" y="12" text-anchor="middle" font-size="10" font-weight="900" font-family="Arial, sans-serif" fill="#000">IMDb</text></svg>
                {{ midia.notaImdb }}
              </span>
              <span v-if="midia.rottenTomatoes != null" class="nota-item" title="Rotten Tomatoes: % de críticas positivas">
                <svg v-if="midia.rottenTomatoes >= 60" class="logo-nota redondo" viewBox="0 0 16 16" aria-label="Rotten Tomatoes (fresco)"><circle cx="8" cy="9" r="6.5" fill="#fa320a" /><path d="M5 3.2c1.2.4 2 .2 3-.8.8 1 1.8 1.2 3 .8-.5 1-1.6 1.5-3 1.4-1.4.1-2.5-.4-3-1.4Z" fill="#00912d" /></svg>
                <svg v-else class="logo-nota redondo" viewBox="0 0 16 16" aria-label="Rotten Tomatoes (podre)"><path d="M8 2.5l1.6 3 3.3-.6-1.4 3 2.5 2.3-3.3.4L9.8 14 8 11.3 6.2 14l-.9-3.4L2 10.2l2.5-2.3-1.4-3 3.3.6Z" fill="#0ac855" /></svg>
                {{ midia.rottenTomatoes }}%
              </span>
              <span v-if="midia.metacritic != null" class="nota-item" title="Metacritic: média da crítica (0 a 100)">
                <span class="nota-meta" :class="corMetacritic(midia.metacritic)">{{ midia.metacritic }}</span>
                <span class="nota-rotulo">Metacritic</span>
              </span>
              <span v-if="midia.nota" class="nota-item" title="TMDB: média dos usuários">
                <svg class="logo-nota" viewBox="0 0 32 16" aria-label="TMDB"><rect width="32" height="16" rx="3" fill="#0d253f" /><text x="16" y="12" text-anchor="middle" font-size="9" font-weight="900" font-family="Arial, sans-serif" fill="#01b4e4">TMDB</text></svg>
                {{ Number(midia.nota).toFixed(1) }}
              </span>
            </div>
            </div>

          </div>

          <!-- progresso e ações: fora do bloco do título para ocupar a largura toda no celular -->
          <div class="hero-extra">
            <!-- progresso na série, numa linha (quanto falta e o ritmo ficam na dica), e o próximo episódio -->
            <div
              v-if="midia.tipo === 'serie' && midia.completo && (progressoSerie.vistos || midia.proximoEpisodio?.data)"
              class="serie-progresso"
              :title="dicaProgresso || undefined"
            >
              <div v-if="progressoSerie.vistos" class="progresso-linha d-flex align-center gap-default">
                <div
                  class="serie-barra"
                  role="progressbar"
                  :aria-valuenow="progressoSerie.pct"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-label="Progresso na série"
                >
                  <span :style="{ width: `${progressoSerie.pct}%` }" />
                </div>
                <span class="progresso-texto">
                  {{ vistosAnimado }}/{{ progressoSerie.lancados }} episódios ·
                  <strong>{{ progressoSerie.pct === 100 ? 'Em dia ✓' : `${pctAnimado}%` }}</strong>
                </span>
              </div>
              <p v-if="midia.proximoEpisodio?.data" class="serie-agenda">
                Próximo: <b>{{ codigoEpisodio(midia.proximoEpisodio) }}</b> ·
                <b class="serie-data">{{ rotuloEstreia(midia.proximoEpisodio.data) }}</b>
              </p>
            </div>

            <!-- ações discretas: ícone redondo + rótulo -->
            <!-- ações: Lista · Assistido · Avaliar · Acompanhar/Compartilhar · ⋮ (Imagem, IMDb, Letterboxd… no modal) -->
            <div class="hero-actions linha-acoes">
              <div class="acao-lista" :class="{ ativa: naLista }">
                <BotaoLista :midia="midia" grande incluir-quero-ver />
                <span>Lista</span>
              </div>
              <AcaoIcone
                rotulo="Assistido"
                :ativa="Boolean(visto)"
                :titulo="visto ? 'Tocar de novo tira dos Assistidos' : 'Marcar como assistido e dar uma nota'"
                @click="clicarAssistido"
              ><IconeApp nome="visto-circulo" /></AcaoIcone>
              <AcaoIcone
                :rotulo="avaliacaoAtual ? `Nota ${avaliacaoAtual.nota}` : 'Avaliar'"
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
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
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

            <!-- a sinopse: três linhas e "Mostrar mais" -->
            <template v-if="midia.sinopse">
              <p v-if="midia.sinopseIdioma" class="sinopse-idioma m-0">Sem tradução para o Brasil: sinopse em {{ midia.sinopseIdioma }}.</p>
              <p id="sinopse-titulo" class="sinopse m-0" :class="{ aberta: sinopseAberta }" :lang="midia.sinopseLingua || null">{{ midia.sinopse }}</p>
              <button
                v-if="midia.sinopse.length > 220"
                class="ler-mais"
                type="button"
                aria-controls="sinopse-titulo"
                :aria-expanded="sinopseAberta"
                @click="sinopseAberta = !sinopseAberta"
              >{{ sinopseAberta ? 'Mostrar menos' : 'Mostrar mais' }}</button>
            </template>
          </div>

          <FichaHero v-if="telaLarga && midia.completo" class="hero-ficha" :midia="midia" @mais="abrirDetalhes" />
        </div>
      </section>

      <main class="conteudo">
        <div v-if="carregando" class="carregando">
          <div class="esqueleto linha" style="width: 90%"></div>
          <div class="esqueleto linha" style="width: 75%"></div>
          <div class="esqueleto linha" style="width: 60%"></div>
        </div>

        <template v-else-if="midia.completo">
          <div ref="abasTitulo" class="ancora-abas" aria-hidden="true"></div>
          <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Detalhes do título" />

          <AbaDetalhes
            v-if="aba === 'detalhes' || (aba === 'novidades' && !novidades.length)"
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
            @ver-dublados="abrirElencoDublado"
            @avaliar="abrirAvaliacao"
          />

          <AbaNovidades
            v-else-if="aba === 'novidades' && novidades.length"
            :midia="midia"
            :novidades="novidades"
            @ver-elenco="abrirElencoDublado"
          />

          <AbaElenco
            v-else-if="aba === 'elenco'"
            :key="midia.chave"
            :midia="midia"
            :eh-admin="ehAdmin"
            :pode-editar="podeEditarDublagem"
            :pode-sugerir="podeSugerir"
            :situacao-auto="situacaoAuto"
            :apagando-dublagem="apagandoDublagem"
            @abrir-ator="abrirAtor"
            @ver-dubladores="modais?.abrir('vendo', $event)"
            @editar-dubladores="modais?.abrir('editar', $event)"
            @sugerir="modais?.abrir('sugerir', $event)"
            @episodios="abrirEpisodiosPessoa"
            @importar="modais?.abrir('importar')"
            @estudios-lote="modais?.abrir('estudios')"
            @apagar="apagarDublagem"
            @auto-importar="importarAutomaticamente(midia)"
          />


          <!-- só o modal de avaliar (o "Avaliar" do topo); a lista fica na seção da aba Detalhes -->
          <PainelAvaliacoes ref="painelAvaliacoes" :key="midia.chave" :chave="midia.chave" :titulo="midia.titulo" :mostrar-lista="false" />
        </template>
      </main>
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

  <ModalCartaoCompartilhar
    v-if="montarCartao"
    :aberto="cartaoAberto"
    :dados="dadosDoCartao"
    :cena-url="midia?.fundo ? imagemFundo(midia.fundo) : null"
    :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
    :nome-do-arquivo="nomeDoArquivoDoCartao"
    :descricao="descricaoDoCartao"
    @fechar="cartaoAberto = false"
  />
  <ModalCanalPluto v-if="ehAdmin && montarPluto" :aberto="editandoPluto" :midia="midia" @salvo="versaoPluto++" @fechar="editandoPluto = false" />
  <ModalLegendaClassico v-if="ehAdmin && montarLegenda" :aberto="editandoLegenda" :midia="midia" @fechar="editandoLegenda = false" />
</template>

<style scoped>
.detalhes-page {
  min-height: 100vh;
  padding-bottom: 32px;
}
/*
 * O banner (computador e tablet): a cena nítida de ponta a ponta, subindo por baixo do menu
 * (.hero-topo) e sumindo embaixo no fundo da página; véu escuro à esquerda e embaixo para o texto.
 * O conteúdo encosta embaixo, na largura do conteúdo do site (a mesma da Início, --largura-conteudo):
 * título e ações à esquerda, a ficha à direita. No celular (≤560px) vale o topo compartilhado (_hero-celular.scss), com a galeria.
 * Os seletores dobrados (.hero.hero-titulo) vencem o section.hero-pagina global (_hero-pagina.scss).
 */
.hero.hero-titulo {
  position: relative;
  display: grid;
  align-content: end;
  min-height: clamp(560px, 82vh, 860px);
  padding: 48px 0 40px;
  overflow: hidden;
  isolation: isolate;
}
.hero-backdrop,
.hero-overlay {
  position: absolute;
  inset: 0;
  z-index: -2;
}
.hero-backdrop {
  background-image: var(--backdrop);
  background-size: cover;
  background-position: center 26%;
  filter: blur(1px) saturate(0.86);
  transform: scale(1.035);
  opacity: 0.48;
}
.hero-cena {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 25%;
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  animation: surgir-cena 0.5s ease both;
}
@keyframes surgir-cena { from { opacity: 0; } }
.hero-overlay {
  z-index: -1;
  background:
    linear-gradient(to bottom, rgba(20, 16, 10, 0.55) 0%, rgba(20, 16, 10, 0) 22%),
    linear-gradient(to right, rgba(20, 16, 10, 0.92) 0%, rgba(20, 16, 10, 0.55) 42%, rgba(20, 16, 10, 0.1) 75%),
    linear-gradient(to top, rgba(20, 16, 10, 0.6) 0%, rgba(20, 16, 10, 0) 60%);
}
/*
 * a transição para o conteúdo (como o banner da Início): o véu também some embaixo, junto com a
 * cena, e aparece o fundo de verdade da página — sem a faixa de cor chapada que marcava o fim do
 * banner. No celular, o véu é o do _hero-celular.scss.
 */
@media (min-width: 561px) {
  .hero-overlay {
    -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  }
}
.hero-titulo .hero-inner {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  align-items: end;
  column-gap: 48px;
  row-gap: 0;
}
.hero-titulo .hero-info,
.hero-titulo .hero-extra { grid-column: 1; }
.hero-ficha { grid-column: 2; grid-row: 1 / span 2; align-self: end; }
/* a sinopse do banner: três linhas, "Mostrar mais" abre o resto */
.sinopse {
  max-width: 600px;
  margin-top: 16px;
  color: rgba(246, 239, 221, 0.86);
  font-size: 14px;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sinopse.aberta { display: block; }
.sinopse-idioma { margin-top: 16px; color: var(--muted); font-size: 12px; font-style: italic; }
.ler-mais {
  margin-top: 8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}
.ler-mais:hover { color: var(--gold); }
.voltar {
  margin-bottom: 16px;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
}
.voltar:hover { color: var(--cream); }
.voltar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.generos { margin: 0 0 8px; color: var(--cream); font-size: 13px; font-weight: 600; }
/* "Lista" no mesmo formato das AcaoIcone: círculo de 40px claro translúcido; ligado = verde-água */
.acao-lista {
  display: grid; justify-items: center; gap: 8px; width: 76px;
  color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 600; text-align: center;
}
.acao-lista :deep(.botao-redondo) {
  width: 40px; height: 40px; border: 0; box-shadow: none; backdrop-filter: none;
  background: rgba(244, 237, 224, 0.1); color: var(--cream);
}
.acao-lista :deep(.botao-redondo:hover) { background: rgba(244, 237, 224, 0.18); }
.acao-lista :deep(.botao-redondo.on) { background: var(--teal); color: #08201d; }
.acao-lista.ativa { color: var(--teal); } /* rótulo verde-água, como nas outras ações ligadas */
.acao-lista :deep(.botao-redondo svg) { width: 20px; height: 20px; }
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
  border-radius: 999px;
  color: var(--teal);
  border: 1px solid rgba(111, 168, 160, 0.36);
  background: rgba(20, 16, 10, 0.34);
  font-size: 11px;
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
/* celular: o topo é centralizado (_hero-celular.scss), a logo também */
@media (max-width: 560px) {
  .logo-titulo { max-width: min(100%, 280px); max-height: 80px; margin-inline: auto; object-position: center bottom; }
}
.original {
  color: var(--muted);
  font-size: 12px;
  font-style: italic;
  margin: 0 0 16px;
}
.hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  color: rgba(246, 239, 221, 0.78);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
/* "Pós-créditos": o mesmo formato da classificação, em dourado (é um aviso para esperar) */
.pos-creditos {
  color: var(--gold); font-weight: 800;
  border: 1px solid rgba(var(--gold-rgb), 0.45); border-radius: 5px; padding: 4px 8px;
}
.pos-creditos svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.classif {
  color: var(--cream);
  font-weight: 800;
  border: 1px solid rgba(244, 237, 224, 0.3);
  border-radius: 5px;
  padding: 4px 8px;
}
/* linha de notas abaixo do título (ícone + número, discreta) */
.notas-linha { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-height: 22px; }
/* dados e notas lado a lado, separados por um ponto */
.dados { gap: 8px 16px; }
.dados .notas-linha:not(:first-child)::before { content: '·'; color: var(--muted); }
@media (max-width: 560px) { .dados { justify-content: center; } }
.nota-item {
  display: inline-flex; align-items: center; gap: 8px;
  color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 800;
  animation: nota-entra 0.25s ease-out both;
}
.logo-nota { width: 30px; height: 15px; flex: 0 0 auto; }
.logo-nota.redondo { width: 16px; height: 16px; }
.nota-rotulo { color: var(--muted); font-size: 11px; font-weight: 600; }
.nota-meta {
  display: inline-grid; place-items: center; min-width: 22px; height: 18px; padding: 0 4px; border-radius: 4px;
  color: #fff; font-size: 11px; font-weight: 800;
}
.nota-meta.boa { background: #54a72a; }
.nota-meta.media { background: #e2a62a; color: var(--sobre-destaque); }
.nota-meta.ruim { background: #d43c34; }
.nota-esq { display: inline-block; width: 52px; height: 16px; border-radius: 4px; }
@keyframes nota-entra { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .nota-item { animation: none; }
}





/* o conteúdo embaixo do banner, na mesma largura dele (a da Início) */
.conteudo {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: -4px auto 0;
}
.carregando { padding: 32px 8px; }
.carregando .linha { height: 15px; border-radius: 8px; margin: 0 auto 8px; }
.ancora-abas { scroll-margin-top: calc(var(--nav-stack-offset) + 72px); }
.painel { animation: subir 0.25s ease both; }
.episodios {
  margin-top: 32px;
  padding-top: 32px;
  border-top: 1px solid rgba(244, 237, 224, 0.09);
}
/* mobile: ações do elenco só com ícone (o nome fica no title/aria-label) */
@media (max-width: 560px) {
  .importar-dublagem { width: 38px; height: 38px; padding: 0; justify-content: center; }
  .importar-dublagem svg { width: 16px; height: 16px; }
  .importar-dublagem .rotulo-acao { display: none; }
  .elenco-cabecalho { flex-wrap: nowrap; align-items: center; }
}
.vazio { color: var(--muted); font-size: 12px; margin: 16px 0 0; }
.detalhe-erro .btn { margin-top: 16px; }
























body.modal-aberto { overflow: hidden; }
/* tablet: uma coluna, a ficha some (ela está na aba Detalhes) */
@media (max-width: 760px) {
  .hero.hero-titulo { min-height: clamp(480px, 70vh, 640px); padding-bottom: 32px; }
  .hero-titulo .hero-inner { grid-template-columns: minmax(0, 1fr); }
  .hero-ficha { display: none; }
  .hero-meta, .hero-actions { justify-content: flex-start; }
}
/* celular: o topo compartilhado (_hero-celular.scss) cuida do resto; aqui só a sinopse e o espaço */
@media (max-width: 560px) {
  .hero.hero-titulo { min-height: 0; display: block; padding: max(96px, 34vw) 16px 24px; }
  .sinopse, .sinopse-idioma { margin-inline: auto; text-align: center; font-size: 13px; }
  .ler-mais { display: block; margin-inline: auto; }
  .generos { font-size: 12px; }
}


/* celular: topo no estilo compartilhado (assets/components/_hero-celular.scss); aqui só o que é desta página */
@media (max-width: 560px) {
  .nota-item { font-size: 12.5px; }
  .logo-nota { width: 26px; height: 13px; }
}

/* ── progresso na série: barra fina e o número ao lado, numa linha ── */
.serie-progresso { margin: 16px 0 0; }
.serie-barra {
  flex: 0 0 200px;
  height: 4px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.16);
  overflow: hidden;
}
.serie-barra span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--teal);
  transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1); /* mesmo ritmo do número animado */
}
.progresso-texto { color: var(--muted); font-size: 12px; white-space: nowrap; }
.progresso-texto strong { color: var(--teal); font-weight: 800; }
.serie-agenda { margin: 8px 0 0; color: var(--muted); font-size: 12px; }
.serie-agenda b { color: var(--cream); font-weight: 700; }
.serie-agenda .serie-data { color: var(--gold); }
/* celular: a barra ocupa o que sobra e o conjunto fica centralizado, como o resto do topo */
@media (max-width: 560px) {
  .progresso-linha { justify-content: center; }
  .serie-barra { flex: 1 1 auto; max-width: 200px; }
  .serie-agenda { text-align: center; }
}

/* ── ações no computador: só os ícones (o nome fica na dica e no leitor de tela), mais juntos ── */
@media (min-width: 561px) {
  .hero-actions { gap: 8px; }
  .hero-actions :deep(.acao),
  .acao-lista { width: auto; }
  .hero-actions :deep(.acao-rotulo),
  .acao-lista > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .hero-actions :deep(.acao-icone),
  .acao-lista :deep(.botao-redondo) { width: 44px; height: 44px; }
}
</style>
