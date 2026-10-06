<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BotaoLista from '@/components/BotaoLista.vue'
import ProvedoresLista from '@/components/ProvedoresLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import TrailerTitulo from '@/components/TrailerTitulo.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import SecaoTemporadas from '@/components/titulo/SecaoTemporadas.vue'
import AbaElenco from '@/components/titulo/AbaElenco.vue'
import TitulosRelacionados from '@/components/TitulosRelacionados.vue'
import MaisDoElenco from '@/components/MaisDoElenco.vue'
import ColecaoTitulo from '@/components/ColecaoTitulo.vue'
import DubladoresDestaque from '@/components/DubladoresDestaque.vue'
import OndeAssistir from '@/components/OndeAssistir.vue'
import AvaliacaoEstrelas from '@/components/AvaliacaoEstrelas.vue'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'
import ModalDublador from '@/components/ModalDublador.vue'
import ModalDubladores from '@/components/ModalDubladores.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import ModalImportarDublagem from '@/components/ModalImportarDublagem.vue'
import ModalEstudiosLote from '@/components/ModalEstudiosLote.vue'
import ModalSugerirDublagem from '@/components/ModalSugerirDublagem.vue'
import { detalhes as buscarDetalhes, episodiosDaPessoaNaSerie, imagem, imagemFundo } from '@/services/tmdb'
import { TIPOS, formatarDuracao, plural, rotuloEstreia, codigoEpisodio } from '@/utils/midia'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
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
const avaliacoes = useAvaliacoesStore()
const conta = useContaStore()
const dublagens = useDublagensStore()

const midia = ref(null)
const erro = ref(false)
// aba na URL (?aba=elenco): voltar para a página reabre a mesma aba
// Guia de pais saiu (o TMDB quase nunca detalha): a classificação fica no topo e o guia do IMDb em "⋮ Mais"
const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco', 'avaliacoes'], padrao: 'detalhes' })
const abasTitulo = ref(null)

// Faixa "Conheça os dubladores": vai para a aba Elenco e sobe até as abas
function abrirElencoDublado() {
  aba.value = 'elenco'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const marcandoComo = ref(null)
const pessoaEpisodios = ref(null)
const episodiosDaPessoa = ref([])
const carregandoEpisodiosPessoa = ref(false)
const erroEpisodiosPessoa = ref(false)
const temporadaModalPessoa = ref(null)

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
    if (midia.value?.completo) return

    try {
      const completo = await buscarDetalhes(tipo.value, id.value)
      if (chave.value !== c) return
      completo.completo = true
      midia.value = completo
      ui.lembrar(completo)
      listas.atualizarComDetalhes(completo)
    } catch {
      if (chave.value === c) erro.value = true
    }
  },
  { immediate: true },
)

const carregando = computed(() => !midia.value?.completo && !erro.value)
// Enquanto os detalhes completos (com as notas do OMDb) não chegam, a linha de notas
// mostra um esqueleto da mesma altura
const carregandoNotas = computed(() => Boolean(midia.value && !midia.value.completo))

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

/* Direção / Roteiro (filmes e séries): mostra 5 nomes e deixa expandir ou recolher */
const LIMITE_CREDITOS = 5
const creditosAbertos = ref(new Set())
const creditoAberto = (grupo) => creditosAbertos.value.has(grupo)
function alternarCreditos(grupo) {
  const novos = new Set(creditosAbertos.value)
  if (novos.has(grupo)) novos.delete(grupo)
  else novos.add(grupo)
  creditosAbertos.value = novos
}
const nomesVisiveis = (grupo, nomes = []) => (creditoAberto(grupo) ? nomes : nomes.slice(0, LIMITE_CREDITOS))
// id de quem dirigiu, para o nome virar link da tela de direção. Títulos guardados em
// cache antes dessa mudança não têm os ids: o nome aparece como texto, sem sumir.
const idDiretor = (nome) =>
  midia.value?.idsDirecao?.[nome] || (midia.value?.direcaoPessoas || []).find((p) => p.nome === nome)?.id || null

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
const STATUS_SERIE = {
  'Returning Series': 'Em exibição',
  Ended: 'Finalizada',
  Canceled: 'Cancelada',
  'In Production': 'Em produção',
  Planned: 'Anunciada',
}
const statusSerie = computed(() => STATUS_SERIE[midia.value?.status] || null)
const temporadasModalPessoa = computed(() => {
  const mapa = new Map()
  for (const ep of episodiosDaPessoa.value) {
    const temporada = Number(ep.temporada)
    if (!Number.isFinite(temporada)) continue
    if (!mapa.has(temporada)) mapa.set(temporada, [])
    mapa.get(temporada).push(ep)
  }
  return [...mapa.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([temporada, episodios]) => ({ temporada, episodios }))
})
const episodiosModalPessoaAtivos = computed(() =>
  temporadasModalPessoa.value.find((item) => item.temporada === Number(temporadaModalPessoa.value))?.episodios ?? [],
)

watch(pessoaEpisodios, (aberto) => {
  if (!aberto) return
  const onKey = (event) => {
    if (event.key === 'Escape') fecharEpisodiosPessoa()
  }
  window.addEventListener('keydown', onKey)
  const stop = watch(pessoaEpisodios, (valor) => {
    if (valor) return
    window.removeEventListener('keydown', onKey)
    stop()
  })
})

function formatarDataEpisodio(data) {
  if (!data) return ''
  const partes = data.split('-')
  if (partes.length !== 3) return data
  return new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}


function abrirAtor(pessoa) {
  if (!pessoa?.id) return
  router.push({ name: 'ator', params: { id: pessoa.id } })
}

/* ---- Dubladores (por obra) ---- */
const atorDublagem = ref(null)  // editando (admin)
const atorVendo = ref(null)     // modal com todos os dubladores
const atorSugerindo = ref(null) // sugestão de dublador/estúdio (usuário)
function aoEnviarSugestao() {
  atorSugerindo.value = null
  // ao reabrir o título, lê do Firestore (se a sugestão for aceita, aparece sem esperar o cache de 30 min)
  dublagens.esquecer([midia.value?.chave].filter(Boolean))
  ui.avisar('Sugestão enviada ✓ Obrigado!')
}
const dubladoresDe = (p) => dublagens.dubladoresDe(midia.value?.chave, p?.id)

// dublagem da obra + importação automática da wiki (admin): composables/useImportacaoAutomatica
const { importandoAuto, situacaoAuto, importarAutomaticamente } = useImportacaoAutomatica(midia, ehAdmin)

function abrirDublador(d) {
  const idPessoa = idDaPessoa(d) // TMDB ou id local ("mw-nome")
  if (!idPessoa) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id: idPessoa } })
}

async function salvarDublador(lista) {
  const ator = atorDublagem.value
  if (!ator || !midia.value?.chave) return
  const ok = await dublagens.definir(midia.value.chave, ator, lista, midia.value)
  ui.avisar(ok ? (lista.length ? 'Dubladores salvos ✓' : 'Dubladores removidos') : 'Não foi possível salvar')
  atorDublagem.value = null
}

/* ---- Importar dublagem da Dublagem Wiki (admin; filmes e séries) ---- */
const importandoDublagem = ref(false)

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

/* ---- Estúdio em lote (admin): quando a importação veio sem estúdio ---- */
const estudiosEmLote = ref(false)
const elencoCompleto = computed(() => [...(midia.value?.elenco || []), ...(midia.value?.elencoSecundario || [])])
function aoAplicarEstudios({ total, estudio }) {
  estudiosEmLote.value = false
  ui.avisar(`${estudio} definido em ${total} ${total === 1 ? 'dublador' : 'dubladores'} ✓`)
}

function aoImportarDublagem({ importados, total }) {
  importandoDublagem.value = false
  ui.avisar(importados === total
    ? `${importados} ${importados === 1 ? 'dublagem importada' : 'dublagens importadas'} ✓`
    : `${importados} de ${total} importadas — algumas falharam`)
}

async function abrirEpisodiosPessoa(pessoa) {
  if (!midia.value?.id || midia.value.tipo !== 'serie' || !pessoa?.id || !pessoa?.episodios) return
  pessoaEpisodios.value = pessoa
  episodiosDaPessoa.value = []
  erroEpisodiosPessoa.value = false
  carregandoEpisodiosPessoa.value = true
  document.body.classList.add('modal-aberto')

  try {
    episodiosDaPessoa.value = await episodiosDaPessoaNaSerie(
      midia.value.id,
      midia.value.temporadasDetalhes || [],
      pessoa.id,
    )
    temporadaModalPessoa.value = temporadasModalPessoa.value[0]?.temporada ?? null
  } catch {
    erroEpisodiosPessoa.value = true
  } finally {
    carregandoEpisodiosPessoa.value = false
  }
}

function fecharEpisodiosPessoa() {
  pessoaEpisodios.value = null
  episodiosDaPessoa.value = []
  temporadaModalPessoa.value = null
  erroEpisodiosPessoa.value = false
  carregandoEpisodiosPessoa.value = false
  document.body.classList.remove('modal-aberto')
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}

/* "⋮ Mais": links externos do título num modal (IMDb, Letterboxd) */
const vendoMaisAcoes = ref(false)
const maisAcoes = computed(() => [
  midia.value?.imdb && { id: 'imdb', icone: 'externo', rotulo: 'Ver no IMDb', descricao: 'Notas, elenco completo e curiosidades' },
  midia.value?.imdb && { id: 'guia', icone: 'externo', rotulo: 'Guia de pais (IMDb)', descricao: 'Violência, linguagem e outros conteúdos, em detalhe' },
  midia.value?.tipo === 'filme' && { id: 'letterboxd', icone: 'externo', rotulo: 'Avaliar no Letterboxd', descricao: 'Abrir o filme no Letterboxd' },
].filter(Boolean))
function escolherMaisAcao(acao) {
  vendoMaisAcoes.value = false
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

// "Avaliar" do topo: abre a aba Avaliações e o modal do painel (o mesmo das páginas de episódio)
const painelAvaliacoes = ref(null)
async function abrirAvaliacao() {
  aba.value = 'avaliacoes'
  await nextTick()
  painelAvaliacoes.value?.abrirAvaliacao()
}

function confirmarNota(notaUsuario, quando = 'hoje') {
  historico.marcar(midia.value, quando, notaUsuario)
  marcandoComo.value = null
  ui.avisar('Salvo em Assistidos ✓')
}




// outro título: as listas de Direção/Roteiro voltam a mostrar só 5 nomes
watch(chave, () => (creditosAbertos.value = new Set()))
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
      <button class="btn secondary radius-md medium" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="midia">
      <section
        class="hero hero-topo"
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
          </div>

          <div class="hero-info">
            <span class="tipo-label">{{ midia.tipo === 'serie' ? 'Série' : 'Filme' }}</span>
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
            <div class="hero-actions">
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
              <AcaoIcone rotulo="Compartilhar" @click="compartilhar">
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              </AcaoIcone>
              <AcaoIcone v-if="maisAcoes.length" rotulo="Mais" titulo="Ver no IMDb, Letterboxd…" @click="vendoMaisAcoes = true">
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
          <nav v-indicador class="abas" aria-label="Detalhes do título">
            <button :class="{ ativa: aba === 'detalhes' }" @click="aba = 'detalhes'">Detalhes</button>
            <button :class="{ ativa: aba === 'elenco' }" @click="aba = 'elenco'">Elenco</button>
            <button :class="{ ativa: aba === 'avaliacoes' }" @click="aba = 'avaliacoes'">Avaliações</button>
          </nav>

          <section v-if="aba === 'detalhes'" class="painel">
            <DubladoresDestaque :chave="midia.chave" :elenco="elencoCompleto" :midia="midia" :ficha="dublagens.fichaDe(midia.chave)" @ver-todos="abrirElencoDublado" />
            <!-- sem dublagem: enquanto a busca automática roda, avisa aqui; se não achar, oferece importar -->
            <p v-if="importandoAuto === midia.chave" class="sem-dublagem buscando" role="status">
              <span class="giro auto-giro" aria-hidden="true"></span>
              Buscando a dublagem na Dublagem Wiki…
            </p>
            <button
              v-else-if="ehAdmin && midia.completo && !dublagens.temDublagem(midia.chave)"
              class="sem-dublagem"
              type="button"
              :title="situacaoAuto?.texto || ''"
              @click="importandoDublagem = true"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
              {{ dublagens.tentativaDe(midia.chave)?.status === 'sem-pagina' ? 'Dublagem não encontrada na wiki' : 'Sem dublagem cadastrada' }} · <b>Importar</b>
            </button>

            <div class="top-grid">
              <div>
                <div class="section-kicker">Sobre o título</div>
                <div class="tags">
                  <span v-for="g in midia.generos.slice(0, 4)" :key="g" class="tag">{{ g }}</span>
                </div>
                <p class="sinopse">{{ midia.sinopse || 'Sinopse ainda não disponível.' }}</p>

                <div v-if="midia.direcaoSerie?.length || midia.roteiro?.length || midia.titulosAlternativos?.length || midia.premios" class="creditos-titulo">
                  <div v-if="midia.premios" class="credito-linha">
                    <span class="credito-rotulo">Prêmios</span>
                    <p class="premios">🏆 {{ midia.premios }}</p>
                  </div>
                  <div v-if="midia.titulosAlternativos?.length" class="credito-linha">
                    <span class="credito-rotulo" title="Também conhecido no Brasil como">No Brasil</span>
                    <div class="credito-pessoas">
                      <span v-for="t in midia.titulosAlternativos" :key="`alt-${t}`" class="credito-tag">{{ t }}</span>
                    </div>
                  </div>
                  <div v-if="midia.direcaoSerie?.length" class="credito-linha">
                    <span class="credito-rotulo">Direção</span>
                    <div class="credito-pessoas">
                      <template v-for="nome in nomesVisiveis('direcao', midia.direcaoSerie)" :key="`direcao-${nome}`">
                        <RouterLink
                          v-if="idDiretor(nome)"
                          :to="`/diretor/${idDiretor(nome)}`"
                          class="credito-tag credito-link"
                        >{{ nome }}</RouterLink>
                        <span v-else class="credito-tag">{{ nome }}</span>
                      </template>
                      <button
                        v-if="midia.direcaoSerie.length > LIMITE_CREDITOS"
                        type="button"
                        class="credito-tag credito-mais"
                        :aria-expanded="creditoAberto('direcao')"
                        @click="alternarCreditos('direcao')"
                      >
                        {{ creditoAberto('direcao') ? 'Mostrar menos' : `+ ${midia.direcaoSerie.length - LIMITE_CREDITOS} mais` }}
                      </button>
                    </div>
                  </div>
                  <div v-if="midia.roteiro?.length" class="credito-linha">
                    <span class="credito-rotulo">Roteiro</span>
                    <div class="credito-pessoas">
                      <span v-for="nome in nomesVisiveis('roteiro', midia.roteiro)" :key="`roteiro-${nome}`" class="credito-tag">{{ nome }}</span>
                      <button
                        v-if="midia.roteiro.length > LIMITE_CREDITOS"
                        type="button"
                        class="credito-tag credito-mais"
                        :aria-expanded="creditoAberto('roteiro')"
                        @click="alternarCreditos('roteiro')"
                      >
                        {{ creditoAberto('roteiro') ? 'Mostrar menos' : `+ ${midia.roteiro.length - LIMITE_CREDITOS} mais` }}
                      </button>
                    </div>
                  </div>
                </div>

                <!-- ficha técnica: dados dos detalhes do TMDB (sem consulta extra) -->
                <dl v-if="midia.ficha?.length" class="ficha">
                  <div v-for="item in midia.ficha" :key="item.rotulo" class="ficha-item">
                    <dt>{{ item.rotulo }}</dt>
                    <dd>{{ item.valor }}</dd>
                  </div>
                </dl>
              </div>

              <OndeAssistir :provedores="midia.provedores" :titulo="midia.titulo" />
            </div>

            <TrailerTitulo :trailers="midia.trailers || []" :titulo="midia.titulo" />

            <SecaoTemporadas
              v-if="midia.tipo === 'serie'"
              :serie="midia"
              :serie-id="midia.id"
              :poster-serie="midia.poster || ''"
              :temporadas="temporadas"
              :progresso="progressoPorTemporada"
            />

            <ColecaoTitulo v-if="midia.colecao" :midia="midia" />
            <MaisDoElenco :midia="midia" />
            <TitulosRelacionados :midia="midia" />

            <p class="situacao">
              <template v-if="visto">
                {{ visto === 'hoje' ? 'assistido hoje · ' : '' }}no histórico
                <template v-if="notaPessoal">
                  · {{ '★'.repeat(notaPessoal) }}{{ '☆'.repeat(5 - notaPessoal) }}
                </template>
              </template>
            </p>
          </section>

          <AbaElenco
            v-else-if="aba === 'elenco'"
            :key="midia.chave"
            :midia="midia"
            :eh-admin="ehAdmin"
            :pode-sugerir="podeSugerir"
            :situacao-auto="situacaoAuto"
            :apagando-dublagem="apagandoDublagem"
            @abrir-ator="abrirAtor"
            @ver-dubladores="atorVendo = $event"
            @editar-dubladores="atorDublagem = $event"
            @sugerir="atorSugerindo = $event"
            @episodios="abrirEpisodiosPessoa"
            @importar="importandoDublagem = true"
            @estudios-lote="estudiosEmLote = true"
            @apagar="apagarDublagem"
            @auto-importar="importarAutomaticamente(midia)"
          />


          <PainelAvaliacoes v-else ref="painelAvaliacoes" :key="midia.chave" :chave="midia.chave" :titulo="midia.titulo" :rotulo="midia.tipo === 'serie' ? 'série' : 'filme'" />
        </template>
      </main>
    </template>
  </div>

  <Teleport to="body">
    <div
      v-if="pessoaEpisodios"
      class="modal-episodios-backdrop"
      role="presentation"
      @click.self="fecharEpisodiosPessoa"
    >
      <section class="modal-episodios" role="dialog" aria-modal="true" :aria-label="`Episódios de ${pessoaEpisodios.nome}`">
        <header class="modal-episodios-cabecalho">
          <div>
            <div class="section-kicker">Participação na série</div>
            <h2>{{ pessoaEpisodios.nome }}</h2>
            <p v-if="pessoaEpisodios.personagem">{{ pessoaEpisodios.personagem }}</p>
          </div>
          <button class="barra-btn modal-fechar" type="button" aria-label="Fechar" @click="fecharEpisodiosPessoa">
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div class="modal-episodios-corpo">
          <div v-if="carregandoEpisodiosPessoa" class="modal-episodios-carregando">Carregando episódios…</div>
          <div v-else-if="erroEpisodiosPessoa" class="modal-episodios-vazio">Não foi possível carregar os episódios desta participação.</div>
          <template v-else-if="episodiosDaPessoa.length">
            <div class="modal-temporadas" role="tablist" aria-label="Temporadas">
              <button
                v-for="item in temporadasModalPessoa"
                :key="item.temporada"
                class="modal-temporada-btn"
                :class="{ ativa: Number(temporadaModalPessoa) === item.temporada }"
                type="button"
                role="tab"
                :aria-selected="Number(temporadaModalPessoa) === item.temporada"
                @click="temporadaModalPessoa = item.temporada"
              >
                T{{ item.temporada }}
                <span>{{ item.episodios.length }}</span>
              </button>
            </div>

            <div v-if="episodiosModalPessoaAtivos.length" class="modal-episodios-lista">
              <article v-for="ep in episodiosModalPessoaAtivos" :key="`${ep.temporada}-${ep.episodio}`" class="modal-episodio-item">
                <div class="modal-episodio-numero">S{{ ep.temporada }}E{{ ep.episodio }}</div>
                <div class="modal-episodio-info">
                  <strong>{{ ep.nome }}</strong>
                  <span v-if="ep.data">{{ formatarDataEpisodio(ep.data) }}</span>
                </div>
                <span v-if="ep.personagem" class="modal-episodio-personagem">{{ ep.personagem }}</span>
              </article>
            </div>
          </template>
          <div v-else class="modal-episodios-vazio">Nenhum episódio encontrado para essa pessoa.</div>
        </div>
      </section>
    </div>
  </Teleport>

  <AvaliacaoEstrelas
    :aberto="Boolean(marcandoComo)"
    :titulo="midia?.titulo ?? ''"
    escolher-quando
    @confirmar="confirmarNota"
    @fechar="marcandoComo = null"
  />

  <ModalDublador
    :aberto="Boolean(atorDublagem)"
    :ator="atorDublagem"
    :titulo="midia?.titulo ?? ''"
    :atuais="atorDublagem ? dubladoresDe(atorDublagem) : []"
    :temporadas="midia?.tipo === 'serie' ? (midia.temporadasDetalhes || []).map((t) => t.numero) : []"
    @salvar="salvarDublador"
    @fechar="atorDublagem = null"
  />

  <ModalImportarDublagem
    :aberto="importandoDublagem"
    :midia="midia"
    @concluido="aoImportarDublagem"
    @fechar="importandoDublagem = false"
  />

  <ModalAcoes
    :aberto="vendoMaisAcoes"
    :titulo="midia?.titulo || ''"
    subtitulo="Mais ações"
    :opcoes="maisAcoes"
    @escolher="escolherMaisAcao"
    @fechar="vendoMaisAcoes = false"
  />

  <ModalSugerirDublagem
    :aberto="Boolean(atorSugerindo)"
    :ator="atorSugerindo"
    :midia="midia"
    :atuais="atorSugerindo ? dubladoresDe(atorSugerindo) : []"
    @enviada="aoEnviarSugestao"
    @fechar="atorSugerindo = null"
  />

  <ModalEstudiosLote
    :aberto="estudiosEmLote"
    :midia="midia"
    :elenco="elencoCompleto"
    @concluido="aoAplicarEstudios"
    @fechar="estudiosEmLote = false"
  />

  <ModalDubladores
    :aberto="Boolean(atorVendo)"
    :ator="atorVendo"
    :titulo="midia?.titulo ?? ''"
    :lista="atorVendo ? dubladoresDe(atorVendo) : []"
    :fonte="dublagens.fonteDe(midia?.chave)"
    @abrir="abrirDublador"
    @fechar="atorVendo = null"
  />
</template>

<style scoped>
.detalhes-page {
  min-height: 100vh;
  padding-bottom: 32px;
}
/* .barra-btn: botão quadrado no padrão da <BarraFlutuante>, usado no fechar do modal de episódios */
.barra-btn {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 13px;
  background: rgba(244, 237, 224, 0.05);
  color: var(--cream);
  cursor: pointer;
}
.barra-btn:hover {
  background: rgba(244, 237, 224, 0.1);
}
.barra-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.barra-btn svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.hero {
  position: relative;
  min-height: 470px;
  padding: 102px 20px 52px;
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
    radial-gradient(circle at 50% 15%, rgba(232, 184, 75, 0.16), transparent 42%);
}
.hero-inner {
  width: min(1040px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  align-items: end;
  column-gap: 34px;
  row-gap: 0;
}
/* "Lista" no mesmo formato das AcaoIcone: círculo de 40px claro translúcido; ligado = verde-água */
.acao-lista {
  display: grid; justify-items: center; gap: 6px; width: 76px;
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
  padding: 5px 9px;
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
  margin: 12px 0 7px;
}
.original {
  color: var(--muted);
  font-size: 12px;
  font-style: italic;
  margin: 0 0 14px;
}
.hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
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
  padding: 2px 7px;
}
.premios { margin: 0; padding-top: 6px; color: var(--cream); font-size: 13px; line-height: 1.5; }
/* linha de notas abaixo do título (ícone + número, discreta) */
.notas-linha { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; min-height: 22px; margin-top: 12px; }
.nota-item {
  display: inline-flex; align-items: center; gap: 6px;
  color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 800;
  animation: nota-entra 0.25s ease-out both;
}
.logo-nota { width: 30px; height: 15px; flex: 0 0 auto; }
.logo-nota.redondo { width: 16px; height: 16px; }
.nota-rotulo { color: var(--muted); font-size: 11px; font-weight: 600; }
.nota-meta {
  display: inline-grid; place-items: center; min-width: 22px; height: 18px; padding: 0 3px; border-radius: 4px;
  color: #fff; font-size: 11px; font-weight: 800;
}
.nota-meta.boa { background: #54a72a; }
.nota-meta.media { background: #e2a62a; color: #231803; }
.nota-meta.ruim { background: #d43c34; }
.nota-esq { display: inline-block; width: 52px; height: 16px; border-radius: 4px; }
@keyframes nota-entra { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .nota-item { animation: none; }
}
.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 18px;
}





.conteudo {
  width: min(1040px, calc(100% - 32px));
  margin: -4px auto 0;
}
.carregando { padding: 30px 10px; }
.carregando .linha { height: 15px; border-radius: 8px; margin: 0 auto 10px; }
.ancora-abas { scroll-margin-top: calc(var(--nav-stack-offset) + 72px); }
.abas {
  position: sticky;
  top: calc(var(--nav-stack-offset) + 72px);
  z-index: 25;
  display: flex;
  gap: 4px;
  width: min(700px, 100%);
  margin: 0 auto 28px;
  padding: 4px;
  border: 1px solid rgba(244, 237, 224, 0.09);
  border-radius: 999px;
  background: rgba(20, 16, 10, 0.66);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  overflow-x: auto;
  scrollbar-width: none;
  transition: top 220ms ease;
}
.abas::-webkit-scrollbar { display: none; }
.abas button {
  flex: 1 0 120px;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 10px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.abas button.ativa { background: var(--gold); color: #231803; }
.painel { animation: subir 0.25s ease both; }
.top-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(270px, 0.65fr);
  gap: 28px;
  align-items: start;
}
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 17px; }
.tag {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(111, 168, 160, 0.34);
  color: var(--teal);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sinopse {
  margin: 0;
  max-width: 64ch;
  color: rgba(246, 239, 221, 0.78);
  font-size: 15px;
  line-height: 1.78;
}
.episodios {
  margin-top: 34px;
  padding-top: 28px;
  border-top: 1px solid rgba(244, 237, 224, 0.09);
}

.situacao {
  margin: 13px 0 0;
  min-height: 14px;
  color: var(--teal);
  font-size: 10.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.creditos-titulo {
  display: grid;
  gap: 14px;
  margin-top: 24px;
  padding-top: 2px;
}
.creditos-titulo + * { margin-top: 0; }
.credito-linha {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  align-items: start;
  gap: 12px;
}
.credito-rotulo {
  padding-top: 6px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.credito-pessoas {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.credito-tag {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.035);
  color: var(--cream);
  font-size: 12px;
}
.credito-link {
  text-decoration: none;
  cursor: pointer;
}
.credito-link:hover {
  color: var(--gold);
  border-color: rgba(232, 184, 75, 0.42);
  background: rgba(232, 184, 75, 0.08);
}
/* ficha técnica: pares rótulo/valor em duas colunas (uma no celular) */
.ficha {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 24px; margin: 22px 0 0;
  padding-top: 18px; border-top: 1px solid rgba(244, 237, 224, 0.08);
}
.ficha-item { min-width: 0; }
.ficha dt { color: var(--muted); font-family: var(--ui); font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.ficha dd { margin: 3px 0 0; color: var(--cream); font-size: 13.5px; line-height: 1.45; }
@media (max-width: 560px) { .ficha { grid-template-columns: minmax(0, 1fr); gap: 12px; }
}
.sem-dublagem {
  display: inline-flex; align-items: center; gap: 8px; margin-bottom: 24px; padding: 8px 14px; border-radius: 999px; cursor: pointer;
  border: 1px dashed rgba(232, 184, 75, 0.45); background: none; color: var(--muted); font-family: var(--ui); font-size: 12px;
}
.sem-dublagem b { color: var(--gold); }
.sem-dublagem.buscando { cursor: default; border-style: solid; border-color: rgba(232, 184, 75, 0.4); color: var(--gold); }
.sem-dublagem:hover { border-style: solid; color: var(--cream); }
.sem-dublagem svg { width: 15px; height: 15px; fill: none; stroke: var(--gold); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
/* mobile: ações do elenco só com ícone (o nome fica no title/aria-label) */
@media (max-width: 560px) {
  .importar-dublagem { width: 38px; height: 38px; padding: 0; justify-content: center; }
  .importar-dublagem svg { width: 16px; height: 16px; }
  .importar-dublagem .rotulo-acao { display: none; }
  .elenco-cabecalho { flex-wrap: nowrap; align-items: center; }
}
.vazio { color: var(--muted); font-size: 12px; margin: 12px 0 0; }
.detalhe-erro .btn { margin-top: 18px; }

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
  gap: 18px;
  padding: 22px 24px 18px;
  border-bottom: 1px solid rgba(244, 237, 224, 0.08);
}
.modal-episodios-cabecalho h2 { margin: 4px 0 4px; font-family: var(--display); font-size: 1.65rem; line-height: 1; }
.modal-episodios-cabecalho p { margin: 0; color: var(--muted); font-size: 12px; }
.modal-fechar { flex: 0 0 auto; }
.modal-fechar span { font-size: 24px; line-height: 1; }
.modal-episodios-corpo { min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 16px 24px 24px; }
.modal-temporadas {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 0 0 10px;
  margin-bottom: 6px;
  scrollbar-width: none;
}
.modal-temporadas::-webkit-scrollbar { display: none; }
.modal-temporada-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(244,237,224,0.1);
  border-radius: 999px;
  padding: 8px 12px;
  background: rgba(244,237,224,0.03);
  color: var(--muted);
  font: inherit;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .05em;
  cursor: pointer;
  transition: .18s ease;
}
.modal-temporada-btn span {
  min-width: 18px;
  padding: 2px 5px;
  border-radius: 999px;
  background: rgba(244,237,224,0.07);
  color: var(--text);
  font-size: 9px;
  letter-spacing: 0;
}
.modal-temporada-btn:hover {
  border-color: rgba(242,194,70,0.35);
  color: var(--text);
}
.modal-temporada-btn.ativa {
  border-color: rgba(242,194,70,0.55);
  background: rgba(242,194,70,0.14);
  color: var(--gold);
}
.modal-temporada-btn.ativa span {
  background: rgba(242,194,70,0.18);
  color: var(--gold);
}
.modal-episodios-lista { display: grid; gap: 8px; }
.modal-episodio-item { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 12px 14px; border: 1px solid rgba(244,237,224,0.07); border-radius: 12px; background: rgba(244,237,224,0.03); }
.modal-episodio-numero { color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: .08em; }
.modal-episodio-info { min-width: 0; }
.modal-episodio-info strong { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.modal-episodio-info span { display: block; margin-top: 3px; color: var(--muted); font-size: 10px; }
.modal-episodio-personagem { max-width: 220px; color: var(--muted); font-size: 11px; text-align: right; }
.modal-episodios-carregando, .modal-episodios-vazio { color: var(--muted); font-size: 13px; padding: 14px 4px; }
body.modal-aberto { overflow: hidden; }
@media (max-width: 760px) {
  .hero { min-height: auto; padding: 98px 16px 34px; }
  .hero-inner { grid-template-columns: 1fr; gap: 20px; align-items: center; }
  .hero-extra { grid-column: 1; }
  .poster-wrap { grid-row: auto; } /* coluna única: pôster volta para cima do título */
  .poster-wrap { width: min(190px, 54vw); margin: 0 auto; }
  .poster { width: 100%; }
  .hero-info { text-align: left; }
  .hero-meta, .hero-actions { justify-content: flex-start; }
  .top-grid { grid-template-columns: 1fr; gap: 24px; }
  .onde-assistir { text-align: left; }
  .tags { justify-content: flex-start; }
    .credito-linha { grid-template-columns: 1fr; gap: 7px; }
  .credito-rotulo { padding-top: 0; }

  .modal-episodios-backdrop { padding: 12px; place-items: end center; }
  .modal-episodios { max-height: 88vh; border-radius: 18px 18px 0 0; }
  .modal-episodios-cabecalho { padding: 18px 18px 14px; }
  .modal-episodios-corpo { padding: 12px 18px 18px; }
  .modal-episodio-item { grid-template-columns: 62px minmax(0, 1fr); }
  .modal-episodio-personagem { grid-column: 2; max-width: none; text-align: left; }
}
@media (max-width: 500px) {
  .barra-btn { width: 38px; height: 38px; }
  .hero { padding-top: 86px; }
  .conteudo { width: min(100% - 24px, 1040px); }
  .abas { top: calc(var(--nav-stack-offset) + 66px); } /* abaixo da barra do título no celular (8px + 54px + folga) */
}

/*
 * Celular (estilo Plex): topo compacto para o conteúdo aparecer na primeira dobra.
 * A cena de fundo fica nítida no alto; pôster pequeno à esquerda e título, informações,
 * notas e ações ao lado — em vez do pôster grande centralizado empurrando tudo para baixo.
 */
@media (max-width: 560px) {
  .hero { padding: 76px 14px 22px; }
  /* a cena aparece no tamanho natural (16:9, largura da tela) no alto: "cover" num topo
     alto ampliava a imagem 2× e ela ficava borrada. Abaixo dela, o degradê vira o fundo. */
  .hero-backdrop {
    opacity: 1; filter: none; transform: none;
    background-size: 100% auto; background-position: center top; background-repeat: no-repeat;
  }
  .hero-overlay {
    background: linear-gradient(180deg, rgba(20, 16, 10, 0.15) 0%, rgba(20, 16, 10, 0.35) 30vw, var(--ink) 56vw);
  }
  /* com galeria: as cenas substituem o fundo fixo; o degradê fica por cima delas,
     mas deixa os toques passarem para a galeria deslizar */
  .hero-backdrop.com-galeria { display: none; }
  .hero-overlay { pointer-events: none; z-index: 1; }
  /* conteúdo do topo acima da galeria e do degradê (a galeria é posicionada e ficaria por cima) */
  .hero-inner { position: relative; z-index: 2; }
  /* informações centralizadas sobre a cena */
  .hero-info { text-align: center; }
  .hero-meta, .notas-linha { justify-content: center; }
  .serie-progresso { margin-left: auto; margin-right: auto; }
  /* sem pôster: o nome do título e a cena de fundo já identificam a obra */
  .hero-inner { grid-template-columns: minmax(0, 1fr); }
  .poster-wrap { display: none; }
  .hero { padding-top: max(96px, 34vw); } /* título sobre a parte de baixo da cena */
  .tipo-label { padding: 3px 7px; font-size: 9px; }
  h1 { font-size: clamp(1.45rem, 7vw, 1.9rem); margin: 8px 0 4px; }
  .original { margin-bottom: 8px; font-size: 11px; }
  .hero-meta { gap: 4px 8px; font-size: 10px; }
  .notas-linha { gap: 4px 12px; margin-top: 8px; }
  .nota-item { font-size: 12.5px; }
  .logo-nota { width: 26px; height: 13px; }
  .hero-inner { row-gap: 0; }
  /* progresso e ações ocupam a largura toda, abaixo do bloco pôster + título */
  .hero-extra { grid-column: 1 / -1; }
  /* 5 ações numa linha (lista, assistido, avaliar, compartilhar, mais) */
  .hero-actions { gap: 4px; margin-top: 14px; justify-content: space-between; flex-wrap: nowrap; }
  .hero-actions :deep(.acao), .acao-lista { width: 62px; }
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
  gap: 12px;
  margin-bottom: 7px;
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
  margin: 9px 0 0;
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
.credito-mais {
  border-style: dashed;
  border-color: rgba(232, 184, 75, 0.45);
  background: transparent;
  color: var(--gold);
  font-family: var(--ui);
  font-weight: 700;
  cursor: pointer;
}
.credito-mais:hover {
  background: rgba(232, 184, 75, 0.1);
}
</style>
