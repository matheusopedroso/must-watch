<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BotaoLista from '@/components/BotaoLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import BotaoAcompanhar from '@/components/BotaoAcompanhar.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import Abas from '@/components/Abas.vue'
import AbaElenco from '@/components/titulo/AbaElenco.vue'
import AbaDetalhes from '@/components/titulo/AbaDetalhes.vue'
import ModaisDublagem from '@/components/titulo/ModaisDublagem.vue'
import AoVivoPluto from '@/components/titulo/AoVivoPluto.vue'
import ModalCanalPluto from '@/components/titulo/ModalCanalPluto.vue'
import ModalEpisodiosPessoa from '@/components/ModalEpisodiosPessoa.vue'
import AvaliacaoEstrelas from '@/components/AvaliacaoEstrelas.vue'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'
import { detalhes as buscarDetalhes, imagem, imagemFundo, notasDoTitulo } from '@/services/tmdb'
import { TIPOS, formatarDuracao, plural, rotuloEstreia, codigoEpisodio } from '@/utils/midia'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { mostrarTitulo, ocultarTitulo } from '@/utils/naoMostrar'
import { atingiuLimite, limiteDe, nomeDoPlano } from '@/utils/planos'
import { temporadasParaAcompanhar } from '@/utils/inicio'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import ModalCartaoCompartilhar from '@/components/ModalCartaoCompartilhar.vue'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { dadosDaSerie, dadosDoFilme, notasDosEpisodios, temCartao } from '@/utils/cartaoCompartilhar'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { usePlano } from '@/composables/usePlano'
import { useImportacaoAutomatica } from '@/composables/useImportacaoAutomatica'
import { useNumeroAnimado } from '@/composables/useFeedback'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const listas = useListasStore()
// "Lista" acesa quando o título está em alguma lista ou no Quero ver
const naLista = computed(() => Boolean(midia.value?.chave)
  && (listas.estaEmAlgumaLista(midia.value.chave) || listas.estaEmQueroVer(midia.value.chave)))
const historico = useHistoricoStore()
const acompanhamento = useAcompanhamentoStore()
const avaliacoes = useAvaliacoesStore()
const config = useConfigStore()
const conta = useContaStore()
const dublagens = useDublagensStore()
const pessoasDoCartao = usePessoasStore()
const planoDoCartao = usePlano()

const midia = ref(null)
const erro = ref(false)
// aba na URL (?aba=elenco): voltar para a página reabre a mesma aba
// Guia de pais saiu (o TMDB quase nunca detalha): a classificação fica no topo e o guia do IMDb em "⋮ Mais"
// avaliações viraram seção no fim da aba Detalhes (não são mais aba)
const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco'], padrao: 'detalhes' })
const ABAS = [
  { id: 'detalhes', rotulo: 'Detalhes' },
  { id: 'elenco', rotulo: 'Elenco' },
]
const abasTitulo = ref(null)

// Faixa "Conheça os dubladores": vai para a aba Elenco e sobe até as abas
function abrirElencoDublado() {
  aba.value = 'elenco'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const marcandoComo = ref(null)
const pessoaEpisodios = ref(null)

const tipo = computed(() => String(route.params.tipo || ''))
const id = computed(() => Number(route.params.id))
const chave = computed(() => (TIPOS[tipo.value] && id.value ? `${tipo.value}:${id.value}` : null))


watch(
  () => `${tipo.value}:${id.value}`,
  async (c) => {
    if (!TIPOS[tipo.value] || !id.value) {
      router.replace('/')
      return
    }

    // links antigos/atalhos com ?temporada=N(&episodio=M): abrem a página da temporada
    if (tipo.value === 'serie' && Number(route.query.temporada)) {
      router.replace({
        name: 'temporada',
        params: { serieId: id.value, temporada: Number(route.query.temporada) },
        query: route.query.episodio ? { episodio: route.query.episodio } : {},
      })
      return
    }

    erro.value = false
    midia.value = ui.obter(c)
    if (midia.value?.completo) { buscarNotas(midia.value, c); return }

    try {
      const completo = await buscarDetalhes(tipo.value, id.value)
      if (chave.value !== c) return
      completo.completo = true
      midia.value = completo
      ui.lembrar(completo)
      listas.atualizarComDetalhes(completo)
      // as notas do OMDb chegam DEPOIS, sem segurar a tela (ver services/tmdb/detalhes.js)
      buscarNotas(completo, c)
    } catch {
      if (chave.value === c) erro.value = true
    }
  },
  { immediate: true },
)

/*
 * As notas externas (IMDb, Rotten Tomatoes, Metacritic) não fazem mais a página esperar.
 *
 * A função `notasOmdb`, fria, leva segundos; com o `await` lá no serviço, a tela ficava em
 * branco esse tempo todo por causa de uma linha de três números. Agora o título desenha com o
 * que o TMDB já deu, e a linha de notas mostra o esqueleto até elas chegarem — que era o que
 * esse esqueleto sempre quis dizer.
 */
const notasPendentes = ref(false)
async function buscarNotas(m, c) {
  if (!m || m.notaImdb !== undefined) return   // já tem (veio do cache da sessão)
  if (!m.imdb) { m.premios = null; return }
  notasPendentes.value = true
  try {
    const notas = await notasDoTitulo(m.imdb)
    if (chave.value === c) Object.assign(m, notas)
  } catch {
    if (chave.value === c) Object.assign(m, { notaImdb: null, rottenTomatoes: null, metacritic: null, premios: null })
  } finally {
    if (chave.value === c) notasPendentes.value = false
  }
}

const carregando = computed(() => !midia.value?.completo && !erro.value)
// a linha de notas mostra um esqueleto da mesma altura enquanto as notas não chegam
const carregandoNotas = computed(() => Boolean(midia.value && (!midia.value.completo || notasPendentes.value)))

// cores do Metacritic: verde (61+), amarelo (40–60), vermelho (até 39)
const corMetacritic = (v) => (v >= 61 ? 'boa' : v >= 40 ? 'media' : 'ruim')

const meta = computed(() => {
  const m = midia.value
  if (!m) return []
  const itens = []
  if (m.ano) itens.push(m.ano)
  if (m.tipo === 'serie') {
    itens.push(m.temporadas ? plural(m.temporadas, 'temporada', 'temporadas') : 'Série')
    if (m.episodios) itens.push(plural(m.episodios, 'episódio', 'episódios'))
  }
  const dur = formatarDuracao(m.duracao)
  if (dur) itens.push(m.tipo === 'serie' ? `${dur} por ep.` : dur)
  return itens
})

const linkImdb = computed(() =>
  midia.value?.imdb
    ? `https://www.imdb.com/title/${midia.value.imdb}/`
    : `https://www.imdb.com/find/?q=${encodeURIComponent(midia.value?.titulo ?? '')}`,
)
const visto = computed(() => (midia.value ? historico.comoAssistiu(midia.value.chave) : null))
const notaPessoal = computed(
  () => historico.itens.find((i) => i.chave === midia.value?.chave)?.notaUsuario ?? null,
)
const avaliacaoAtual = computed(() => (midia.value?.chave ? avaliacoes.obter(midia.value.chave) : null))
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso (convite) e não é admin sugere dublador/estúdio em vez de editar
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)
const temporadas = computed(() => midia.value?.temporadasDetalhes ?? [])

/* ── progresso na série: só contam episódios que já foram lançados ── */
const vistosPorTemporada = computed(() => {
  const mapa = new Map()
  const prefixo = `${chave.value}:s`
  for (const k of Object.keys(historico.episodiosVistos || {})) {
    if (!k.startsWith(prefixo)) continue
    const m = k.slice(prefixo.length).match(/^(\d+)e(\d+)$/)
    if (m) mapa.set(Number(m[1]), (mapa.get(Number(m[1])) || 0) + 1)
  }
  return mapa
})
function lancadosNaTemporada(t) {
  const prox = midia.value?.proximoEpisodio
  if (!prox?.data) return t.episodios
  if (t.numero > prox.temporada) return 0
  if (t.numero === prox.temporada) return Math.max(0, Math.min(t.episodios, prox.episodio - 1))
  return t.episodios
}
const progressoPorTemporada = computed(
  () =>
    new Map(
      temporadas.value.map((t) => {
        const lancados = lancadosNaTemporada(t)
        const vistos = Math.min(vistosPorTemporada.value.get(t.numero) || 0, lancados)
        return [t.numero, { lancados, vistos, completa: lancados > 0 && vistos >= lancados }]
      }),
    ),
)
const progressoSerie = computed(() => {
  let lancados = 0
  let vistos = 0
  for (const p of progressoPorTemporada.value.values()) {
    lancados += p.lancados
    vistos += p.vistos
  }
  return { lancados, vistos, pct: lancados ? Math.round((vistos / lancados) * 100) : 0 }
})
// microinteração: o número de vistos e a % contam até o valor novo ao marcar episódios
const vistosAnimado = useNumeroAnimado(() => progressoSerie.value?.vistos || 0)
const pctAnimado = useNumeroAnimado(() => progressoSerie.value?.pct || 0)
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
const cartaoAberto = ref(false)
const dublagemDoCartao = computed(() => {
  for (const pessoa of (midia.value?.elenco || []).slice(0, 3)) {
    const dub = dublagens.dubladoresDe(midia.value.chave, pessoa?.id)[0]
    if (dub?.nome) {
      return { dublador: dub.nome, foto: pessoasDoCartao.fotoFinal(idDaPessoa(dub), dub.foto), personagem: pessoa.personagem }
    }
  }
  return null
})
const corDoCartao = computed(() => corDoDestaque(destaqueAplicado(config.aparencia, planoDoCartao.plano.value)))
const dadosDoCartao = computed(() => (midia.value?.tipo === 'serie'
  ? dadosDaSerie({
    serie: midia.value,
    progresso: progressoSerie.value,
    notas: notasDosEpisodios(avaliacoes.dados, `${chave.value}:s`),
    dublagem: dublagemDoCartao.value,
    perfil: config.perfil,
    cor: corDoCartao.value,
  })
  : dadosDoFilme({
    filme: midia.value,
    avaliacao: avaliacaoAtual.value,
    dublagem: dublagemDoCartao.value,
    perfil: config.perfil,
    cor: corDoCartao.value,
  })))
const podeCompartilharCartao = computed(() => Boolean(midia.value?.completo) && temCartao(dadosDoCartao.value))
const descricaoDoCartao = computed(() => (midia.value?.tipo === 'serie'
  ? 'Seu progresso na série, a sua média nos episódios e quem dubla — numa imagem para postar.'
  : 'A sua nota, o que você achou e quem dublou — numa imagem para postar.'))
const nomeDoArquivoDoCartao = computed(() => (midia.value?.titulo || 'must-watch')
  .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))

const STATUS_SERIE = {
  'Returning Series': 'Em exibição',
  Ended: 'Finalizada',
  Canceled: 'Cancelada',
  'In Production': 'Em produção',
  Planned: 'Anunciada',
}
const statusSerie = computed(() => STATUS_SERIE[midia.value?.status] || null)
function abrirAtor(pessoa) {
  if (!pessoa?.id) return
  router.push({ name: 'ator', params: { id: pessoa.id } })
}


// dublagem da obra + importação automática da wiki (admin): composables/useImportacaoAutomatica
const { importandoAuto, situacaoAuto, importarAutomaticamente } = useImportacaoAutomatica(midia, ehAdmin)

// modais de dublagem (ver, editar, sugerir, importar, estúdios em lote): components/titulo/ModaisDublagem
const modais = ref(null)

/* ---- Apagar a dublagem do título (admin): importação errada, dubladores inventados ---- */
const apagandoDublagem = ref(false)
async function apagarDublagem() {
  const c = midia.value?.chave
  if (!c || apagandoDublagem.value) return
  if (!(await ui.confirmar({
    grupo: 'Dublagem',
    titulo: `Apagar a dublagem de ${midia.value.titulo}?`,
    mensagem: 'Remove todos os dubladores deste título, a fonte da importação e os índices. Dubladores que não aparecem em mais nada somem da busca. A importação automática não roda de novo; dá para importar à mão depois.',
    confirmar: 'Apagar',
    perigo: true,
  }))) return
  apagandoDublagem.value = true
  try {
    const resultado = await dublagens.apagarObra(c)
    if (!resultado) {
      ui.avisar('Não foi possível apagar agora')
      return
    }
    const extra = resultado.orfaos.length
      ? ` · ${resultado.orfaos.length} ${resultado.orfaos.length === 1 ? 'dublador sem outras obras removido' : 'dubladores sem outras obras removidos'}`
      : ''
    ui.avisar(`Dublagem apagada${extra}`)
  } finally {
    apagandoDublagem.value = false
  }
}

const elencoCompleto = computed(() => [...(midia.value?.elenco || []), ...(midia.value?.elencoSecundario || [])])
// episódios de um ator na série (o modal busca e organiza por temporada)
function abrirEpisodiosPessoa(pessoa) {
  if (midia.value?.tipo !== 'serie' || !pessoa?.id || !pessoa?.episodios) return
  pessoaEpisodios.value = pessoa
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}

/*
 * Acompanhar (sininho, BotaoAcompanhar): sempre à vista — no canto do pôster (computador) e na linha
 * de ações no celular (lá o pôster não aparece; o Compartilhar fica na barra do topo). Em série com
 * temporada por vir, pergunta: a série inteira ou só aquela temporada.
 */
const temporadasAcompanhaveis = computed(() => temporadasParaAcompanhar(midia.value))
/* pausar série: some do Continuar Assistindo e de "Suas estreias" até retomar */
const pausada = computed(() => Boolean(midia.value?.tipo === 'serie' && acompanhamento.estaPausada(midia.value.chave)))
function alternarPausa() {
  const pausou = acompanhamento.alternarPausa(midia.value)
  ui.avisar(pausou ? 'Série pausada — sai do Continuar Assistindo até você retomar' : 'Série retomada ✓')
}

/* "⋮ Mais": links externos do título num modal (IMDb, Letterboxd) */
const vendoMaisAcoes = ref(false)
/* "Não me mostre este" (Perfil → Conteúdo lista e desfaz) */
const escondido = computed(() => (config.naoMostrar?.titulos || []).some((t) => t.chave === midia.value?.chave))
function alternarEscondido() {
  if (!midia.value) return
  if (escondido.value) {
    config.naoMostrar = mostrarTitulo(config.naoMostrar, midia.value.chave)
    ui.avisar('Volta a aparecer nas sugestões')
    return
  }
  // teto por plano (utils/planos.js)
  const quantos = (config.naoMostrar?.titulos || []).length
  if (atingiuLimite(conta.plano, 'titulosOcultos', quantos)) {
    ui.avisar(`O plano ${nomeDoPlano(conta.plano)} esconde até ${limiteDe(conta.plano, 'titulosOcultos')} títulos.`)
    return
  }
  config.naoMostrar = ocultarTitulo(config.naoMostrar, midia.value)
  ui.avisar('Não aparece mais nas sugestões')
}

const maisAcoes = computed(() => [
  midia.value?.tipo === 'serie' && (pausada.value
    ? { id: 'retomar', icone: 'pausar', ativa: true, rotulo: 'Série pausada', descricao: 'Tocar retoma: volta para o Continuar Assistindo e "Suas estreias"' }
    : { id: 'pausar', icone: 'pausar', rotulo: 'Pausar série', descricao: 'Sai do Continuar Assistindo e de "Suas estreias" até você retomar' }),
  midia.value?.imdb && { id: 'imdb', icone: 'externo', rotulo: 'Ver no IMDb', descricao: 'Notas, elenco completo e curiosidades' },
  midia.value?.imdb && { id: 'guia', icone: 'externo', rotulo: 'Guia de pais (IMDb)', descricao: 'Violência, linguagem e outros conteúdos, em detalhe' },
  midia.value?.tipo === 'filme' && { id: 'letterboxd', icone: 'externo', rotulo: 'Avaliar no Letterboxd', descricao: 'Abrir o filme no Letterboxd' },
  escondido.value
    ? { id: 'mostrar', icone: 'visto', ativa: true, rotulo: 'Escondido das sugestões', descricao: 'Tocar desfaz: volta a aparecer nas grades, faixas e no sorteio' }
    : { id: 'esconder', rotulo: 'Não me mostre este', descricao: 'Some das sugestões. Continua abrindo por link e pela busca' },
  ehAdmin.value && { id: 'pluto', icone: 'assistir', rotulo: 'Canal fixo na Pluto TV', descricao: 'Admin: título com canal próprio, sempre no ar' },
].filter(Boolean))

// alguma opção do ⋮ ligada (ex.: série pausada): o botão "Mais" fica marcado, como as outras ações ligadas
const maisAtivo = computed(() => maisAcoes.value.some((o) => o.ativa))
// admin: canal fixo da Pluto TV (o selo relê do cache quando a versão muda)
const editandoPluto = ref(false)
const versaoPluto = ref(0)
function escolherMaisAcao(acao) {
  vendoMaisAcoes.value = false
  if (acao === 'pluto') { editandoPluto.value = true; return }
  if (acao === 'pausar' || acao === 'retomar') { alternarPausa(); return }
  if (acao === 'esconder' || acao === 'mostrar') { alternarEscondido(); return }
  const urls = {
    imdb: linkImdb.value,
    guia: midia.value?.imdb ? `https://www.imdb.com/title/${midia.value.imdb}/parentalguide` : '',
    letterboxd: `https://letterboxd.com/tmdb/${midia.value?.id}/`,
  }
  const url = urls[acao] || ''
  if (url) window.open(url, '_blank', 'noopener')
}

async function compartilhar() {
  if (!midia.value) return
  const url = window.location.href
  try {
    if (navigator.share) {
      await navigator.share({
        title: midia.value.titulo,
        text: `Confira ${midia.value.titulo} no Must Watch`,
        url,
      })
      return
    }
    await copiarLink(url)
    ui.avisar('Link copiado ✓')
  } catch (e) {
    if (e?.name === 'AbortError') return
    try {
      await copiarLink(url)
      ui.avisar('Link copiado ✓')
    } catch {
      ui.avisar('Não foi possível compartilhar')
    }
  }
}

async function copiarLink(url) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url)
    return
  }
  const area = document.createElement('textarea')
  area.value = url
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  area.remove()
  if (!ok) throw new Error('copy failed')
}

/*
 * Um botão só, "Assistido": marca e abre o modal da nota, onde também dá para
 * dizer se assistiu hoje (padrão) ou se já tinha visto antes. Tocar de novo desmarca.
 */
async function clicarAssistido() {
  if (!(await ui.exigirLogin('visto', clicarAssistido))) return
  if (visto.value) {
    historico.desmarcar(midia.value.chave)
    ui.avisar('Removido de Assistidos')
    return
  }
  marcandoComo.value = 'escolher'
}

// "Avaliar" do topo: abre o modal do painel (a lista de avaliações é uma seção da aba Detalhes)
const painelAvaliacoes = ref(null)
async function abrirAvaliacao() {
  painelAvaliacoes.value?.abrirAvaliacao()
}

function confirmarNota(notaUsuario, quando = 'hoje') {
  historico.marcar(midia.value, quando, notaUsuario)
  marcandoComo.value = null
  ui.avisar('Salvo em Assistidos ✓')
}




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
      :compartilhar-desabilitado="!midia"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro && !midia" class="estado detalhe-erro">
      <h2>Não deu para carregar</h2>
      <p>Volte e tente abrir o título novamente.</p>
      <button class="btn contorno radius-md smaller" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="midia">
      <section
        class="hero hero-topo hero-pagina hero-celular"
        :style="midia.fundo ? { '--backdrop': `url(${imagemFundo(midia.fundo)})` } : undefined"
      >
        <div class="hero-backdrop" :class="{ 'com-galeria': midia.cenas?.length > 1 }" aria-hidden="true"></div>
        <!-- celular: cenas deslizando para o lado (a primeira é o banner) -->
        <HeroGaleria :cenas="midia.cenas || []" :titulo="midia.titulo" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <img
              v-if="midia.poster"
              class="poster"
              :src="imagem(midia.poster)"
              :alt="`Pôster de ${midia.titulo}`"
            />
            <div v-else class="poster vazio">sem pôster</div>
            <!-- acompanhar: sempre à vista, no canto do pôster -->
            <BotaoAcompanhar :midia="midia" :temporadas="temporadasAcompanhaveis" grande class="poster-acompanhar" />
          </div>

          <div class="hero-info">
            <span class="d-inline-flex flex-wrap align-center gap-sx">
              <span class="tipo-label">{{ midia.tipo === 'serie' ? 'Série' : 'Filme' }}</span>
              <!-- passando agora num canal da Pluto TV -->
              <AoVivoPluto v-if="midia.titulo" :midia="midia" :versao="versaoPluto" />
            </span>
            <h1>{{ midia.titulo }}</h1>
            <p
              v-if="midia.tituloOriginal && midia.tituloOriginal !== midia.titulo"
              class="original"
            >
              {{ midia.tituloOriginal }}
            </p>

            <div class="hero-meta">
              <span v-if="midia.classificacao" class="classif">{{ midia.classificacao.codigo }}</span>
              <span v-for="item in meta" :key="item">{{ item }}</span>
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

          <!-- progresso e ações: fora do bloco do título para ocupar a largura toda no celular -->
          <div class="hero-extra">
            <!-- progresso na série + próximo episódio -->
            <div v-if="midia.tipo === 'serie' && midia.completo" class="serie-progresso">
              <div class="serie-progresso-topo">
                <span>
                  {{
                    progressoSerie.vistos
                      ? `${vistosAnimado} de ${plural(progressoSerie.lancados, 'episódio', 'episódios')}`
                      : 'Nenhum episódio marcado ainda'
                  }}
                </span>
                <strong v-if="progressoSerie.vistos">{{ progressoSerie.pct === 100 ? 'Em dia ✓' : `${pctAnimado}%` }}</strong>
              </div>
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
              <p class="serie-agenda">
                <template v-if="midia.proximoEpisodio?.data">
                  Próximo episódio: <b>{{ codigoEpisodio(midia.proximoEpisodio) }}</b> ·
                  <b class="serie-data">{{ rotuloEstreia(midia.proximoEpisodio.data) }}</b>
                </template>
                <template v-else-if="statusSerie">{{ statusSerie }}</template>
              </p>
            </div>

            <!-- ações discretas: ícone redondo + rótulo -->
            <!-- ações: Lista · Assistido · Avaliar · Compartilhar · ⋮ (IMDb e Letterboxd no modal) -->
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
              ><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16.5 9.5" /></svg></AcaoIcone>
              <AcaoIcone
                :rotulo="avaliacaoAtual ? `Nota ${avaliacaoAtual.nota}` : 'Avaliar'"
                :ativa="Boolean(avaliacaoAtual)"
                :titulo="avaliacaoAtual ? 'Editar sua avaliação' : 'Avaliar e escrever uma análise'"
                @click="abrirAvaliacao()"
              ><svg viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9Z" /></svg></AcaoIcone>
              <!-- celular: o pôster (com o sininho) não aparece; o "Acompanhar" fica aqui, no lugar do
                   "Compartilhar" (que está na barra do topo) — 6 ações não cabem numa linha -->
              <BotaoAcompanhar
                class="so-celular"
                estilo="acao"
                :midia="midia"
                :temporadas="temporadasAcompanhaveis"
              />
              <AcaoIcone
                v-if="podeCompartilharCartao"
                rotulo="Imagem"
                :titulo="midia.tipo === 'serie' ? 'Gerar uma imagem do seu progresso nesta série' : 'Gerar uma imagem deste filme para postar'"
                @click="cartaoAberto = true"
              >
                <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m3 16 5-5 4 4 3-3 6 6" /><circle cx="8.5" cy="9" r="1.5" /></svg>
              </AcaoIcone>
              <AcaoIcone class="so-computador" rotulo="Compartilhar" @click="compartilhar">
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              </AcaoIcone>
              <AcaoIcone
                v-if="maisAcoes.length"
                :rotulo="pausada ? 'Pausada' : 'Mais'"
                :ativa="maisAtivo"
                :titulo="pausada ? 'Série pausada — mais opções' : 'Ver no IMDb, Letterboxd…'"
                @click="vendoMaisAcoes = true"
              >
                <svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="18.5" r="1.4" /></svg>
              </AcaoIcone>
            </div>
          </div>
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
          <Abas v-model="aba" :abas="ABAS" variante="capsula" grudada rotulo="Detalhes do título" />

          <AbaDetalhes
            v-if="aba === 'detalhes'"
            :midia="midia"
            :eh-admin="ehAdmin"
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

          <AbaElenco
            v-else-if="aba === 'elenco'"
            :key="midia.chave"
            :midia="midia"
            :eh-admin="ehAdmin"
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
    :aberto="cartaoAberto"
    :dados="dadosDoCartao"
    :cena-url="midia?.fundo ? imagemFundo(midia.fundo) : null"
    :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
    :nome-do-arquivo="nomeDoArquivoDoCartao"
    :descricao="descricaoDoCartao"
    @fechar="cartaoAberto = false"
  />
  <ModalCanalPluto v-if="ehAdmin" :aberto="editandoPluto" :midia="midia" @salvo="versaoPluto++" @fechar="editandoPluto = false" />
</template>

<style scoped>
.detalhes-page {
  min-height: 100vh;
  padding-bottom: 32px;
}
.hero {
  position: relative;
  min-height: 470px;
  padding: 104px 24px 56px;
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
.hero-overlay {
  z-index: -1;
  background:
    linear-gradient(180deg, rgba(20, 16, 10, 0.64) 0%, rgba(20, 16, 10, 0.56) 28%, var(--ink) 100%),
    radial-gradient(circle at 50% 15%, rgba(var(--gold-rgb), 0.16), transparent 42%);
}
.hero-inner {
  width: min(1040px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  align-items: end;
  column-gap: 32px;
  row-gap: 0;
}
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
/* progresso + ações: no desktop ficam na coluna do título, logo abaixo dele */
.hero-extra { grid-column: 2; max-width: 720px; align-self: start; }
/* o pôster ocupa as duas linhas (título + ações) e fica centralizado em relação ao bloco todo */
.poster-wrap { grid-row: 1 / span 2; align-self: center; }
.hero-info { align-self: end; }
.poster-wrap {
  position: relative;
}
.poster-acompanhar { position: absolute; top: 8px; right: 8px; }
/* "Acompanhar" na linha de ações só no celular (no computador está no pôster); "Compartilhar", o contrário */
.hero-actions .so-celular { display: none; }
@media (max-width: 560px) {
  .hero-actions .so-celular { display: flex; }
  .hero-actions .so-computador { display: none; }
}
.poster {
  display: block;
  width: 220px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 13px;
  background: var(--ink-2);
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(244, 237, 224, 0.09);
}
.poster.vazio {
  display: grid;
  place-items: center;
  color: var(--muted);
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
  font-size: 10px;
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
.classif {
  color: var(--cream);
  font-weight: 800;
  border: 1px solid rgba(244, 237, 224, 0.3);
  border-radius: 5px;
  padding: 4px 8px;
}
/* linha de notas abaixo do título (ícone + número, discreta) */
.notas-linha { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-height: 22px; margin-top: 16px; }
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





.conteudo {
  width: min(1040px, calc(100% - 32px));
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
@media (max-width: 760px) {
  .hero { min-height: auto; padding: 96px 16px 32px; }
  .hero-inner { grid-template-columns: 1fr; gap: 24px; align-items: center; }
  .hero-extra { grid-column: 1; }
  .poster-wrap { grid-row: auto; } /* coluna única: pôster volta para cima do título */
  .poster-wrap { width: min(190px, 54vw); margin: 0 auto; }
  .poster { width: 100%; }
  .hero-info { text-align: left; }
  .hero-meta, .hero-actions { justify-content: flex-start; }
  .onde-assistir { text-align: left; }
}
@media (max-width: 500px) {
    .hero { padding-top: 88px; }
  .conteudo { width: min(100% - 24px, 1040px); }
}

/* celular: topo no estilo compartilhado (assets/components/_hero-celular.scss); aqui só o que é desta página */
@media (max-width: 560px) {
  .nota-item { font-size: 12.5px; }
  .logo-nota { width: 26px; height: 13px; }
}

/* ── progresso na série ── */
.serie-progresso {
  max-width: 420px;
  margin: 16px 0 4px;
}
.serie-progresso-topo {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 8px;
  font-size: 12.5px;
  color: var(--muted);
}
.serie-progresso-topo strong {
  color: var(--teal);
  font-size: 12px;
  font-weight: 800;
}
.serie-barra {
  height: 6px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.12);
  overflow: hidden;
}
.serie-barra span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--teal), #8cc7be);
  transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1); /* mesmo ritmo do número animado */
}
.serie-agenda {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}
.serie-agenda b {
  color: var(--cream);
  font-weight: 700;
}
.serie-agenda .serie-data {
  color: var(--gold);
}
</style>
