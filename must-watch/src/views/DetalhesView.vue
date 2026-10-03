<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'
import BotaoLista from '@/components/BotaoLista.vue'
import ProvedoresLista from '@/components/ProvedoresLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import TrailerTitulo from '@/components/TrailerTitulo.vue'
import FaixaDubladores from '@/components/FaixaDubladores.vue'
import SeletorTemporada from '@/components/SeletorTemporada.vue'
import OndeAssistir from '@/components/OndeAssistir.vue'
import AvaliacaoEstrelas from '@/components/AvaliacaoEstrelas.vue'
import AvaliarMidiaModal from '@/components/AvaliarMidiaModal.vue'
import ModalDublador from '@/components/ModalDublador.vue'
import ModalDubladores from '@/components/ModalDubladores.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import ModalImportarDublagem from '@/components/ModalImportarDublagem.vue'
import ModalEstudiosLote from '@/components/ModalEstudiosLote.vue'
import ModalSugerirDublagem from '@/components/ModalSugerirDublagem.vue'
import { detalhes as buscarDetalhes, episodiosDaTemporada, episodiosDaPessoaNaSerie, imagem, imagemFundo } from '@/services/tmdb'
import { TIPOS, formatarDuracao, plural, rotuloEstreia, codigoEpisodio } from '@/utils/midia'
import { SIGNIFICADO_CLASSIFICACAO, iconeDescritor } from '@/utils/classificacao'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useSessaoStore } from '@/stores/sessao'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { useEstudiosStore } from '@/stores/estudios'
import { encontrarPaginaAutomatica, estudiosUsados, listaFinal } from '@/services/importarDublagem'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { idAuditoriaObra, registrarProblemaDublagem, resolverProblemaDublagem } from '@/services/auditoriaDublagens'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const listas = useListasStore()
const historico = useHistoricoStore()
const sessao = useSessaoStore()
const avaliacoes = useAvaliacoesStore()
const conta = useContaStore()
const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()
const estudiosStore = useEstudiosStore()

const midia = ref(null)
const erro = ref(false)
// aba na URL (?aba=elenco): voltar para a página reabre a mesma aba
const aba = useAbaNaUrl({ validas: ['detalhes', 'elenco', 'guia', 'avaliacoes'], padrao: 'detalhes' })
const abasTitulo = ref(null)

// Faixa "Conheça os dubladores": vai para a aba Elenco e sobe até as abas
function abrirElencoDublado() {
  aba.value = 'elenco'
  abasTitulo.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const marcandoComo = ref(null)
const trocando = ref('')
const temporadaSelecionada = ref(null)
// até este número, as temporadas aparecem como botões; acima, num seletor com busca
const LIMITE_BOTOES_TEMPORADA = 8

/* ── linha de temporadas: setas, roda do mouse e temporada ativa sempre visível ── */
const trilhoTemporadas = ref(null)
const podeRolarEsq = ref(false)
const podeRolarDir = ref(false)

function atualizarSetasTemporadas() {
  const el = trilhoTemporadas.value
  if (!el) return
  podeRolarEsq.value = el.scrollLeft > 4
  podeRolarDir.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}
function rolarTemporadas(direcao) {
  const el = trilhoTemporadas.value
  if (el) el.scrollBy({ left: direcao * el.clientWidth * 0.8, behavior: 'smooth' })
}
/* no computador, a roda do mouse (vertical) rola a linha para o lado enquanto houver para onde ir */
function rolarTemporadasComRoda(evento) {
  const el = trilhoTemporadas.value
  if (!el || Math.abs(evento.deltaX) > Math.abs(evento.deltaY)) return
  const temParaOnde = evento.deltaY > 0 ? podeRolarDir.value : podeRolarEsq.value
  if (!temParaOnde) return // chegou na ponta: deixa a página rolar normalmente
  evento.preventDefault()
  el.scrollLeft += evento.deltaY
}
function mostrarTemporadaAtiva() {
  nextTick(() => {
    const el = trilhoTemporadas.value
    const ativa = el?.querySelector('.temporada-btn.ativa')
    if (ativa) {
      el.scrollTo({ left: ativa.offsetLeft - el.clientWidth / 2 + ativa.offsetWidth / 2, behavior: 'smooth' })
    }
    window.setTimeout(atualizarSetasTemporadas, 350)
  })
}
onMounted(() => window.addEventListener('resize', atualizarSetasTemporadas, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('resize', atualizarSetasTemporadas))
const episodios = ref([])
const carregandoEpisodios = ref(false)
const erroEpisodios = ref(false)
const processandoTemporada = ref(false)
const episodioAlvo = ref(null)
const pessoaEpisodios = ref(null)
const episodiosDaPessoa = ref([])
const carregandoEpisodiosPessoa = ref(false)
const erroEpisodiosPessoa = ref(false)
const temporadaModalPessoa = ref(null)
const avaliando = ref(false)
const carregandoAvaliacoes = ref(false)
const erroAvaliacoes = ref(false)
const spoilersRevelados = ref(new Set())
const moderandoAvaliacoes = ref(new Set())

const tipo = computed(() => String(route.params.tipo || ''))
const id = computed(() => Number(route.params.id))
const chave = computed(() => (TIPOS[tipo.value] && id.value ? `${tipo.value}:${id.value}` : null))

function temporadaDaRota(midiaAtual) {
  if (midiaAtual?.tipo !== 'serie') return null
  const solicitada = Number(route.query.temporada)
  if (solicitada && midiaAtual.temporadasDetalhes?.some((s) => s.numero === solicitada)) {
    return solicitada
  }
  return temporadaPadrao(midiaAtual)
}

/*
 * Temporada que abre por padrão ("a atual"):
 *   1. a que a pessoa está assistindo (tem vistos e não terminou)
 *   2. terminou temporadas: a próxima já lançada (ou a última que viu, se não houver)
 *   3. nunca assistiu: a mais recente já lançada
 */
function temporadaPadrao(midiaAtual) {
  const lista = midiaAtual?.temporadasDetalhes || []
  if (!lista.length) return 1
  // calculado aqui mesmo (e não com progressoPorTemporada): esta função roda na
  // montagem da página, antes de os computed de progresso existirem
  const vistos = new Map()
  const prefixo = `${midiaAtual.chave}:s`
  for (const k of Object.keys(historico.episodiosVistos || {})) {
    const m = k.startsWith(prefixo) && k.slice(prefixo.length).match(/^(\d+)e\d+$/)
    if (m) vistos.set(Number(m[1]), (vistos.get(Number(m[1])) || 0) + 1)
  }
  const prox = midiaAtual.proximoEpisodio
  const lancados = (t) => {
    if (!prox?.data || t.numero < prox.temporada) return t.episodios
    if (t.numero > prox.temporada) return 0
    return Math.max(0, Math.min(t.episodios, prox.episodio - 1))
  }
  const completa = (t) => lancados(t) > 0 && (vistos.get(t.numero) || 0) >= lancados(t)

  const emAndamento = lista.find((t) => vistos.get(t.numero) && !completa(t))
  if (emAndamento) return emAndamento.numero
  const completas = lista.filter(completa)
  if (completas.length) {
    const ultima = completas[completas.length - 1].numero
    return lista.find((t) => t.numero > ultima && lancados(t))?.numero ?? ultima
  }
  const lancadas = lista.filter((t) => lancados(t))
  return (lancadas[lancadas.length - 1] || lista[0]).numero
}

async function focarEpisodioAlvo() {
  if (!episodioAlvo.value || temporadaSelecionada.value !== episodioAlvo.value.temporada) return
  await nextTick()
  requestAnimationFrame(() => {
    const el = document.getElementById(`episodio-${midia.value?.id}-${episodioAlvo.value.temporada}-${episodioAlvo.value.episodio}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('destacado')
    window.setTimeout(() => el.classList.remove('destacado'), 1800)
  })
}

watch(
  () => `${tipo.value}:${id.value}`,
  async (c) => {
    if (!TIPOS[tipo.value] || !id.value) {
      router.replace('/')
      return
    }

    erro.value = false
    temporadaSelecionada.value = null
    episodios.value = []
    erroEpisodios.value = false
    midia.value = ui.obter(c)
    if (midia.value?.completo) {
      temporadaSelecionada.value = temporadaDaRota(midia.value)
      episodioAlvo.value = midia.value.tipo === 'serie' && route.query.episodio
        ? { temporada: temporadaSelecionada.value, episodio: Number(route.query.episodio) }
        : null
      return
    }

    try {
      const completo = await buscarDetalhes(tipo.value, id.value)
      if (chave.value !== c) return
      completo.completo = true
      midia.value = completo
      temporadaSelecionada.value = temporadaDaRota(completo)
      episodioAlvo.value = completo.tipo === 'serie' && route.query.episodio
        ? { temporada: temporadaSelecionada.value, episodio: Number(route.query.episodio) }
        : null
      ui.lembrar(completo)
      listas.atualizarComDetalhes(completo)
    } catch {
      if (chave.value === c) erro.value = true
    }
  },
  { immediate: true },
)

const carregando = computed(() => !midia.value?.completo && !erro.value)
const nota = computed(() => {
  const m = midia.value
  if (!m) return null
  if (m.notaImdb) return { valor: m.notaImdb, fonte: 'IMDb' }
  if (m.nota) return { valor: m.nota.toFixed(1), fonte: 'TMDB' }
  return null
})

// Enquanto os detalhes completos (com as notas do OMDb) não chegam, os quadros de
// nota aparecem com "—" pulsando, em vez de surgirem do nada depois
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

const rotuloDirecao = computed(() => (midia.value?.tipo === 'serie' ? 'Criação' : 'Direção'))
const linkImdb = computed(() =>
  midia.value?.imdb
    ? `https://www.imdb.com/title/${midia.value.imdb}/`
    : `https://www.imdb.com/find/?q=${encodeURIComponent(midia.value?.titulo ?? '')}`,
)
const podeTrocar = computed(() => Boolean(midia.value && sessao.contem(midia.value.chave)))
const visto = computed(() => (midia.value ? historico.comoAssistiu(midia.value.chave) : null))
const notaPessoal = computed(
  () => historico.itens.find((i) => i.chave === midia.value?.chave)?.notaUsuario ?? null,
)
const avaliacaoAtual = computed(() => (midia.value?.chave ? avaliacoes.obter(midia.value.chave) : null))
const avaliacoesPublicas = computed(() => (midia.value?.chave ? avaliacoes.publicasPara(midia.value.chave) : []))
const minhasAvaliacoesPublicas = computed(() => avaliacoesPublicas.value.filter((item) => item.isMine))
const outrasAvaliacoes = computed(() => avaliacoesPublicas.value.filter((item) => !item.isMine))
const avaliacoesVisiveis = computed(() => avaliacoesPublicas.value.filter((item) => !item.oculto))
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso (convite) e não é admin sugere dublador/estúdio em vez de editar
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)
const mediaAvaliacoes = computed(() => {
  const notas = avaliacoesVisiveis.value.map((item) => Number(item.nota)).filter((nota) => Number.isFinite(nota))
  if (!notas.length) return null
  return notas.reduce((soma, nota) => soma + nota, 0) / notas.length
})
const temporadas = computed(() => midia.value?.temporadasDetalhes ?? [])
const temporadaAtual = computed(() =>
  temporadas.value.find((s) => s.numero === temporadaSelecionada.value) ?? null,
)
const episodiosVistos = computed(() =>
  episodios.value.filter((e) =>
    historico.episodioVisto(chave.value, temporadaSelecionada.value, e.numero),
  ).length,
)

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

watch(chave, ocultarSpoilersAoTrocarMidia)

watch(
  [aba, chave],
  async ([novaAba, novaChave]) => {
    if (novaAba !== 'avaliacoes' || !novaChave || carregandoAvaliacoes.value) return
    carregandoAvaliacoes.value = true
    erroAvaliacoes.value = false
    try {
      await avaliacoes.carregarPublicas(novaChave)
    } catch {
      erroAvaliacoes.value = true
    } finally {
      carregandoAvaliacoes.value = false
    }
  },
  { immediate: true },
)

function formatarDataAvaliacao(data) {
  if (!data) return ''
  const numero = Number(data)
  if (!Number.isFinite(numero)) return ''
  return new Date(numero).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function spoilerRevelado(id) {
  return spoilersRevelados.value.has(String(id))
}

function revelarSpoiler(id) {
  const novos = new Set(spoilersRevelados.value)
  novos.add(String(id))
  spoilersRevelados.value = novos
}

function estaModerando(id) {
  return moderandoAvaliacoes.value.has(String(id))
}

async function moderarAvaliacao(item) {
  if (!ehAdmin.value || !item?.id || !chave.value || estaModerando(item.id)) return

  const novos = new Set(moderandoAvaliacoes.value)
  novos.add(String(item.id))
  moderandoAvaliacoes.value = novos

  try {
    const ocultar = !item.oculto
    const ok = await avaliacoes.moderar(chave.value, item.userId, ocultar)
    if (ok) {
      ui.avisar(ocultar ? 'Comentário ocultado ✓' : 'Comentário restaurado ✓')
    } else {
      ui.avisar('Não foi possível moderar este comentário')
    }
  } finally {
    const atualizados = new Set(moderandoAvaliacoes.value)
    atualizados.delete(String(item.id))
    moderandoAvaliacoes.value = atualizados
  }
}

function ocultarSpoilersAoTrocarMidia() {
  spoilersRevelados.value = new Set()
}

const temporadaTodosVistos = computed(() =>
  episodios.value.length > 0 &&
  episodios.value.every((episodio) =>
    historico.episodioVisto(chave.value, temporadaSelecionada.value, episodio.numero),
  ),
)

async function carregarEpisodios() {
  if (midia.value?.tipo !== 'serie' || !midia.value?.id || !temporadaSelecionada.value) return

  const alvo = `${midia.value.chave}:s${temporadaSelecionada.value}`
  carregandoEpisodios.value = true
  erroEpisodios.value = false

  try {
    const dados = await episodiosDaTemporada(midia.value.id, temporadaSelecionada.value)
    if (`${midia.value?.chave}:s${temporadaSelecionada.value}` !== alvo) return
    episodios.value = dados
    void focarEpisodioAlvo()
  } catch {
    if (`${midia.value?.chave}:s${temporadaSelecionada.value}` === alvo) {
      episodios.value = []
      erroEpisodios.value = true
    }
  } finally {
    if (`${midia.value?.chave}:s${temporadaSelecionada.value}` === alvo) {
      carregandoEpisodios.value = false
    }
  }
}

watch(
  [() => midia.value?.chave, temporadaSelecionada],
  () => carregarEpisodios(),
  { immediate: true },
)

async function alternarEpisodio(episodio) {
  if (!(await ui.exigirLogin('visto', () => alternarEpisodio(episodio)))) return
  if (!midia.value?.chave || !temporadaSelecionada.value) return
  const marcado = historico.alternarEpisodio(
    midia.value.chave,
    temporadaSelecionada.value,
    episodio.numero,
    midia.value,
  )
  ui.avisar(marcado ? `Episódio ${episodio.numero} marcado como visto ✓` : `Episódio ${episodio.numero} desmarcado`)
}

async function alternarTodosEpisodios() {
  if (!(await ui.exigirLogin('visto', () => alternarTodosEpisodios()))) return
  if (!midia.value?.chave || !temporadaSelecionada.value || !episodios.value.length || processandoTemporada.value) return
  processandoTemporada.value = true
  try {
    const marcar = !temporadaTodosVistos.value
    await historico.alternarTemporada(
      midia.value.chave,
      temporadaSelecionada.value,
      episodios.value,
      midia.value,
      temporadaTodosVistos.value,
    )
    ui.avisar(marcar ? `Temporada marcada como vista ✓` : `Temporada desmarcada`)
  } finally {
    processandoTemporada.value = false
  }
}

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

function abrirEpisodio(episodio) {
  if (!midia.value?.id || !temporadaSelecionada.value || !episodio?.numero) return
  router.push({
    name: 'episodio',
    params: {
      serieId: midia.value.id,
      temporada: temporadaSelecionada.value,
      episodio: episodio.numero,
    },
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

/*
 * A dublagem da obra é carregada assim que o título abre (1 leitura, com cache
 * de 30 min). Para o admin, se a obra ainda não tem nenhum dublador e não houve
 * tentativa recente, a importação automática da Dublagem Wiki roda em segundo plano.
 */
const tentadosNaSessao = new Set()
const importandoAuto = ref(null) // chave da obra enquanto a busca automática roda

/* Situação da importação automática desta obra (só o admin vê) */
const situacaoAuto = computed(() => {
  const c = midia.value?.chave
  if (!c) return null
  if (importandoAuto.value === c) return { tipo: 'buscando', texto: 'Procurando a dublagem na Dublagem Wiki…' }
  const t = dublagens.tentativaDe(c)
  if (!t?.status) return dublagens.temDublagem(c) ? null : { tipo: 'pendente', texto: 'Importação automática ainda não rodou para este título.' }
  const data = t.em ? new Date(t.em).toLocaleDateString('pt-BR') : ''
  if (t.status === 'importado') return { tipo: 'ok', texto: `Importado automaticamente da Dublagem Wiki em ${data}.` }
  if (t.status === 'sem-pagina') return { tipo: 'aviso', texto: `Nenhuma página confiável na wiki (${data}). Nova tentativa em 30 dias — ou use Importar dublagem.` }
  if (t.status === 'erro') return { tipo: 'erro', texto: `A última tentativa falhou (${data}). Tenta de novo amanhã — ou use Importar dublagem.` }
  return null
})

watch(
  [() => (midia.value?.completo ? midia.value.chave : null), ehAdmin],
  async ([c, admin]) => {
    if (!c) return
    await dublagens.carregar(c)
    if (!admin || tentadosNaSessao.has(c) || !dublagens.precisaAutoImportar(c)) return
    tentadosNaSessao.add(c)
    importarAutomaticamente(midia.value)
  },
  { immediate: true },
)

async function importarAutomaticamente(obra) {
  const c = obra?.chave
  if (!c) return
  importandoAuto.value = c
  ui.avisar('Procurando a dublagem na Dublagem Wiki…')
  try {
    const existentesDe = (atorId) => dublagens.dubladoresDe(c, atorId)
    const achado = await encontrarPaginaAutomatica(obra, existentesDe)
    // só grava o que é seguro: ator do elenco do TMDB que ainda não tem dublador
    const seguras = achado ? achado.resultado.linhas.filter((l) => l.situacao === 'novo') : []
    if (!seguras.length) {
      await dublagens.marcarTentativa(c, 'sem-pagina', achado?.pagina?.url || null)
      // auditoria: sem página na wiki, ou página achada sem nenhum ator do elenco reconhecido
      if (!achado || !dublagens.temDublagem(c)) {
        registrarProblemaDublagem({
          id: idAuditoriaObra(c),
          motivo: achado ? 'sem-correspondencia' : 'sem-pagina',
          origem: 'automatica',
          titulo: obra.titulo,
          chave: c,
          pagina: achado?.pagina?.titulo || null,
          url: achado?.pagina?.url || null,
        })
      }
      if (midia.value?.chave === c) {
        ui.avisar(achado ? 'Dublagem da wiki já estava cadastrada' : 'Nenhuma dublagem encontrada na wiki para este título')
      }
      return
    }

    const estudiosPagina = achado.resultado.estudios
    const padrao = estudiosPagina.length === 1 ? estudiosPagina[0] : null
    for (const nome of estudiosUsados(seguras, padrao)) await estudiosStore.adicionar(nome)

    const ok = await dublagens.definirLote(
      c,
      seguras.map((l) => ({ ator: l.ator, lista: listaFinal(l, padrao) })),
      obra,
      { fonte: achado.pagina, autoImport: { status: 'importado', pagina: achado.pagina.url } },
    )
    if (!ok) throw new Error('gravação recusada')
    resolverProblemaDublagem({ chave: c, pagina: achado.pagina.titulo })
    if (midia.value?.chave === c) {
      ui.avisar(`Dublagem importada automaticamente: ${seguras.length} ${seguras.length === 1 ? 'ator' : 'atores'} ✓`)
    }
  } catch (erro) {
    console.warn('[Must Watch] Importação automática da dublagem falhou:', erro?.message || erro, erro)
    await dublagens.marcarTentativa(c, 'erro')
    registrarProblemaDublagem({
      id: idAuditoriaObra(c), motivo: 'erro', origem: 'automatica', titulo: obra.titulo, chave: c,
      mensagem: erro?.message || String(erro),
    })
    if (midia.value?.chave === c) ui.avisar('Não foi possível buscar a dublagem na wiki agora')
  } finally {
    if (importandoAuto.value === c) importandoAuto.value = null
  }
}

function abrirDublador(d) {
  const idPessoa = idDaPessoa(d) // TMDB ou id local ("mw-nome")
  if (!idPessoa) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id: idPessoa } })
}

// Cartões do elenco: quem vem sem foto do TMDB usa a do complemento local
const comFotoLocal = (p) => {
  const foto = pessoasStore.fotoFinal(p.id, p.foto)
  return foto === p.foto ? p : { ...p, foto }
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
const fonteDublagem = computed(() => dublagens.fonteDe(midia.value?.chave))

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

/* ---- Elenco: principais × demais (os demais só são renderizados ao clicar) ---- */
const abaElenco = ref('principais')
const qtdSecundario = ref(20)

const elencoSecundario = computed(() => midia.value?.elencoSecundario || [])
/* Busca no elenco: ator, personagem ou dublador, nas duas abas ao mesmo tempo */
const buscaElenco = ref('')
const normalizarBusca = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const termoElenco = computed(() => normalizarBusca(buscaElenco.value))
const buscandoElenco = computed(() => termoElenco.value.length >= 2)
const resultadosElenco = computed(() => {
  if (!buscandoElenco.value || !midia.value) return []
  const termo = termoElenco.value
  return [...(midia.value.elenco || []), ...elencoSecundario.value].filter((p) =>
    [p.nome, p.personagem, ...dubladoresDe(p).map((d) => d.nome)].some((t) => normalizarBusca(t).includes(termo)))
})

const elencoAtual = computed(() => {
  if (!midia.value) return []
  if (buscandoElenco.value) return resultadosElenco.value
  return abaElenco.value === 'demais'
    ? elencoSecundario.value.slice(0, qtdSecundario.value)
    : midia.value.elenco || []
})
const totalAbaElenco = computed(() => {
  if (buscandoElenco.value) return resultadosElenco.value.length
  return abaElenco.value === 'demais' ? elencoSecundario.value.length : (midia.value?.elenco?.length || 0)
})
const restanteSecundario = computed(() => Math.max(0, elencoSecundario.value.length - qtdSecundario.value))

// fotos do complemento local para os cartões exibidos sem foto (uma consulta a cada 30)
watch(elencoAtual, (lista) => {
  const ids = (lista || []).map((p) => p.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
}, { immediate: true })


watch(() => midia.value?.chave, () => {
  abaElenco.value = 'principais'
  qtdSecundario.value = 20
  buscaElenco.value = ''
})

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

async function trocar() {
  if (!midia.value) return
  trocando.value = 'buscando'
  try {
    const novo = await sessao.trocar(midia.value.chave)
    trocando.value = ''
    ui.trocarDetalhes(novo)
  } catch {
    trocando.value = 'falhou'
    setTimeout(() => (trocando.value = ''), 1400)
  }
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

async function abrirAvaliacao() {
  if (!(await ui.exigirLogin('avaliar', () => (avaliando.value = true)))) return
  avaliando.value = true
}

function confirmarNota(notaUsuario, quando = 'hoje') {
  historico.marcar(midia.value, quando, notaUsuario)
  marcandoComo.value = null
  ui.avisar('Salvo em Assistidos ✓')
}

async function salvarAvaliacao(avaliacao) {
  if (!midia.value?.chave) return
  const resultado = await avaliacoes.salvar(midia.value.chave, avaliacao)
  await avaliacoes.carregarPublicas(midia.value.chave)
  avaliando.value = false
  ui.avisar(resultado?.publicada ? 'Avaliação salva e publicada ✓' : 'Avaliação salva neste dispositivo ✓')
}

async function removerAvaliacao() {
  if (!midia.value?.chave) return
  const resultado = await avaliacoes.remover(midia.value.chave)
  await avaliacoes.carregarPublicas(midia.value.chave)
  avaliando.value = false
  ui.avisar(resultado?.publicada ? 'Avaliação removida' : 'Avaliação removida')
}

// trocou de temporada (ou a série carregou): centraliza a temporada ativa e atualiza as setas
watch([temporadaSelecionada, () => temporadas.value.length], mostrarTemporadaAtiva, { flush: 'post' })

// A linha de temporadas só existe na aba Detalhes: ao voltar de outra aba ela é
// montada de novo e as setas precisam ser recalculadas (antes sumiam até trocar de temporada)
watch(trilhoTemporadas, (el) => { if (el) mostrarTemporadaAtiva() }, { flush: 'post' })

// outro título: as listas de Direção/Roteiro voltam a mostrar só 5 nomes
watch(chave, () => (creditosAbertos.value = new Set()))
</script>

<template>
  <div class="detalhes-page">
    <BarraFlutuante
      :titulo="midia?.titulo"
      titulo-fallback="Detalhes"
      :compartilhar-desabilitado="!midia"
      :letterboxd-id="midia?.tipo === 'filme' ? midia?.id : null"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro && !midia" class="estado detalhe-erro">
      <h2>Não deu para carregar</h2>
      <p>Volte e tente abrir o título novamente.</p>
      <button class="btn btn-contorno-claro" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="midia">
      <section
        class="hero"
        :style="midia.fundo ? { '--backdrop': `url(${imagemFundo(midia.fundo)})` } : undefined"
      >
        <div class="hero-backdrop" aria-hidden="true"></div>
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
            <BotaoLista :midia="midia" grande class="poster-btn left" />
            <BotaoQueroVer :midia="midia" grande class="poster-btn right" />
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

            <div v-if="nota || carregandoNotas" class="notas" :aria-busy="carregandoNotas">
              <div
                class="nota-imdb"
                :class="{ carregando: carregandoNotas }"
                :title="!carregandoNotas && midia.votosImdb ? `${midia.votosImdb.toLocaleString('pt-BR')} votos no ${nota?.fonte}` : ''"
              >
                <span class="estrela">★</span>
                <span class="nota-valor">{{ carregandoNotas ? '—' : nota?.valor }}</span>
                <span class="nota-fonte">{{ carregandoNotas ? 'IMDb' : nota?.fonte }}</span>
              </div>
              <div
                v-if="carregandoNotas || midia.rottenTomatoes != null"
                class="nota-extra"
                :class="{ carregando: carregandoNotas }"
                title="Rotten Tomatoes: % de críticas positivas"
              >
                <span class="nota-extra-valor" :class="{ fresco: !carregandoNotas && midia.rottenTomatoes >= 60 }">
                  {{ carregandoNotas ? '—' : `${midia.rottenTomatoes}%` }}
                </span>
                <span class="nota-fonte">Rotten Tomatoes</span>
              </div>
              <div
                v-if="carregandoNotas || midia.metacritic != null"
                class="nota-extra"
                :class="{ carregando: carregandoNotas }"
                title="Metacritic: média da crítica (0 a 100)"
              >
                <span class="nota-meta" :class="carregandoNotas ? 'vazia' : corMetacritic(midia.metacritic)">
                  {{ carregandoNotas ? '—' : midia.metacritic }}
                </span>
                <span class="nota-fonte">Metacritic</span>
              </div>
            </div>

            <!-- progresso na série + próximo episódio -->
            <div v-if="midia.tipo === 'serie' && midia.completo" class="serie-progresso">
              <div class="serie-progresso-topo">
                <span>
                  {{
                    progressoSerie.vistos
                      ? `${progressoSerie.vistos} de ${plural(progressoSerie.lancados, 'episódio', 'episódios')}`
                      : 'Nenhum episódio marcado ainda'
                  }}
                </span>
                <strong v-if="progressoSerie.vistos">{{ progressoSerie.pct === 100 ? 'Em dia ✓' : `${progressoSerie.pct}%` }}</strong>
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

            <div class="hero-actions">
              <button
                class="btn btn-hoje btn-assistido small"
                :class="{ feito: visto }"
                :aria-pressed="Boolean(visto)"
                :title="visto ? 'Tocar de novo tira dos Assistidos' : 'Marcar como assistido e dar uma nota'"
                @click="clicarAssistido"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                Assistido
              </button>
              <button
                class="btn btn-avaliar small radius-md"
                :class="{ feito: Boolean(avaliacaoAtual) }"
                type="button"
                @click="abrirAvaliacao()"
              >
                {{ avaliacaoAtual ? `★ ${avaliacaoAtual.nota}/10 · Editar avaliação` : '★ Avaliar' }}
              </button>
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
          <nav class="abas" aria-label="Detalhes do título">
            <button :class="{ ativa: aba === 'detalhes' }" @click="aba = 'detalhes'">Detalhes</button>
            <button :class="{ ativa: aba === 'elenco' }" @click="aba = 'elenco'">Elenco</button>
            <button :class="{ ativa: aba === 'guia' }" @click="aba = 'guia'">Guia de pais</button>
            <button :class="{ ativa: aba === 'avaliacoes' }" @click="aba = 'avaliacoes'">Avaliações</button>
          </nav>

          <section v-if="aba === 'detalhes'" class="painel">
            <FaixaDubladores :chave="midia.chave" :elenco="midia.elenco || []" @abrir="abrirElencoDublado" />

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
              </div>

              <OndeAssistir :provedores="midia.provedores" :titulo="midia.titulo" />
            </div>

            <TrailerTitulo :trailers="midia.trailers || []" :titulo="midia.titulo" />

            <section v-if="midia.tipo === 'serie'" class="episodios">
              <div class="episodios-cabecalho">
                <div>
                  <div class="section-kicker">Episódios</div>
                  <h2>{{ temporadaAtual?.nome || `Temporada ${temporadaSelecionada}` }}</h2>
                </div>
                <div v-if="temporadaAtual && episodios.length" class="episodios-cabecalho-acoes">
                  <span class="progresso-episodios">
                    {{ episodiosVistos }}/{{ episodios.length }} vistos
                  </span>
                  <button
                    class="temporada-marcar-todos"
                    type="button"
                    :disabled="processandoTemporada"
                    @click="alternarTodosEpisodios"
                  >
                    {{ processandoTemporada ? 'Salvando…' : temporadaTodosVistos ? 'Desmarcar temporada' : 'Marcar temporada como vista' }}
                  </button>
                </div>
              </div>

              <SeletorTemporada
                v-if="temporadas.length > LIMITE_BOTOES_TEMPORADA"
                v-model="temporadaSelecionada"
                :temporadas="temporadas"
                :progresso="progressoPorTemporada"
                class="seletor-temporada"
              />
              <div v-else-if="temporadas.length" class="temporadas-wrap">
              <button
                v-show="podeRolarEsq"
                class="temporadas-seta esquerda"
                type="button"
                aria-label="Temporadas anteriores"
                @click="rolarTemporadas(-1)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <div
                ref="trilhoTemporadas"
                class="temporadas-trilho"
                aria-label="Temporadas"
                @scroll.passive="atualizarSetasTemporadas"
                @wheel="rolarTemporadasComRoda"
              >
                <button
                  v-for="temporada in temporadas"
                  :key="temporada.numero"
                  class="temporada-btn"
                  :class="{ ativa: temporadaSelecionada === temporada.numero }"
                  @click="temporadaSelecionada = temporada.numero"
                >
                  Temporada {{ temporada.numero }}
                  <small v-if="!progressoPorTemporada.get(temporada.numero)?.lancados">em breve</small>
                  <small v-else-if="progressoPorTemporada.get(temporada.numero).completa" class="temporada-ok">✓</small>
                  <small v-else-if="progressoPorTemporada.get(temporada.numero).vistos">
                    {{ progressoPorTemporada.get(temporada.numero).vistos }}/{{ progressoPorTemporada.get(temporada.numero).lancados }}
                  </small>
                  <small v-else>{{ temporada.episodios }}</small>
                  <span
                    v-if="progressoPorTemporada.get(temporada.numero)?.vistos && !progressoPorTemporada.get(temporada.numero).completa"
                    class="temporada-barra"
                    aria-hidden="true"
                  >
                    <span
                      :style="{
                        width: `${(progressoPorTemporada.get(temporada.numero).vistos / progressoPorTemporada.get(temporada.numero).lancados) * 100}%`,
                      }"
                    />
                  </span>
                </button>
              </div>
              <button
                v-show="podeRolarDir"
                class="temporadas-seta direita"
                type="button"
                aria-label="Próximas temporadas"
                @click="rolarTemporadas(1)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
              </div>

              <div v-if="carregandoEpisodios" class="episodios-lista">
                <div v-for="n in 3" :key="n" class="episodio-item esqueleto episodio-esqueleto" aria-hidden="true"></div>
              </div>
              <div v-else-if="erroEpisodios" class="episodios-vazio">
                Não foi possível carregar os episódios desta temporada.
              </div>
              <div v-else-if="episodios.length" class="episodios-lista">
                <article
                  v-for="episodio in episodios"
                  :id="`episodio-${midia.id}-${temporadaSelecionada}-${episodio.numero}`"
                  :key="episodio.id || episodio.numero"
                  class="episodio-item"
                  role="button"
                  tabindex="0"
                  @click="abrirEpisodio(episodio)"
                  @keydown.enter.prevent="abrirEpisodio(episodio)"
                  @keydown.space.prevent="abrirEpisodio(episodio)"
                >
                  <div class="episodio-capa">
                    <img
                      v-if="episodio.imagem"
                      :src="imagem(episodio.imagem, 'm')"
                      :alt="`${episodio.numero}. ${episodio.nome}`"
                      loading="lazy"
                    />
                    <div v-else class="episodio-capa-vazia">E{{ episodio.numero }}</div>
                    <span v-if="historico.episodioVisto(midia.chave, temporadaSelecionada, episodio.numero)" class="episodio-selo">✓ VISTO</span>
                  </div>

                  <div class="episodio-corpo">
                    <div class="episodio-meta">
                      <span>EP. {{ episodio.numero }}</span>
                      <span v-if="episodio.data">{{ formatarDataEpisodio(episodio.data) }}</span>
                      <span v-if="episodio.duracao">{{ episodio.duracao }} min</span>
                    </div>
                    <div class="episodio-titulo">
                      <h3>{{ episodio.nome }}</h3>
                      <button
                        class="botao-redondo episodio-olho"
                        :class="{ on: historico.episodioVisto(midia.chave, temporadaSelecionada, episodio.numero) }"
                        :aria-label="historico.episodioVisto(midia.chave, temporadaSelecionada, episodio.numero) ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
                        :title="historico.episodioVisto(midia.chave, temporadaSelecionada, episodio.numero) ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
                        @click.stop="alternarEpisodio(episodio)"
                      >
                        <svg v-if="historico.episodioVisto(midia.chave, temporadaSelecionada, episodio.numero)" viewBox="0 0 24 24" aria-hidden="true">
                          <path class="check" d="m5 12.5 4.5 4.5L19 7.5" />
                        </svg>
                        <svg v-else viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </button>
                    </div>
                    <p>{{ episodio.sinopse || 'Sinopse ainda não disponível.' }}</p>
                    <div v-if="episodio.nota" class="episodio-acoes">
                      <span class="episodio-nota">★ {{ episodio.nota }}</span>
                    </div>
                  </div>
                </article>
              </div>
              <p v-else class="episodios-vazio">Nenhum episódio disponível para esta temporada.</p>
            </section>

            <div class="acoes-secundarias">
              <a class="btn btn-ouro" :href="linkImdb" target="_blank" rel="noopener">Ver no IMDb</a>
              <button
                v-if="podeTrocar"
                class="btn btn-trocar"
                :class="{ girando: trocando === 'buscando' }"
                :disabled="trocando === 'buscando'"
                @click="trocar"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                  <path d="M3 21v-5h5" />
                </svg>
                {{ trocando === 'buscando' ? 'Buscando…' : trocando === 'falhou' ? 'Nada novo' : 'Trocar' }}
              </button>
            </div>

            <p class="situacao">
              <template v-if="visto">
                {{ visto === 'hoje' ? 'assistido hoje · ' : '' }}no histórico
                <template v-if="notaPessoal">
                  · {{ '★'.repeat(notaPessoal) }}{{ '☆'.repeat(5 - notaPessoal) }}
                </template>
              </template>
            </p>
          </section>

          <section v-else-if="aba === 'elenco'" class="painel">
            <!-- filmes: a direção já aparece em "Sobre o título"; séries mostram a criação aqui -->
            <p v-if="midia.tipo === 'serie' && midia.direcao.length" class="direcao">
              {{ rotuloDirecao }}: <b>{{ midia.direcao.join(', ') }}</b>
            </p>

            <div v-if="midia.elenco.length" class="elenco-secao">
              <div class="elenco-cabecalho">
                <div>
                  <div class="section-kicker">{{ midia.tipo === 'serie' ? 'Pessoas na série' : 'Pessoas no filme' }}</div>
                  <h2>{{ totalAbaElenco }} {{ buscandoElenco ? (totalAbaElenco === 1 ? 'resultado' : 'resultados') : 'nomes' }}</h2>
                </div>
                <button
                  v-if="ehAdmin"
                  class="importar-dublagem"
                  type="button"
                  title="Importar dublagem (wiki ou ficha colada)"
                  aria-label="Importar dublagem"
                  @click="importandoDublagem = true"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
                  <span class="rotulo-acao">Importar dublagem</span>
                </button>
                <button
                  v-if="ehAdmin && dublagens.temDublagem(midia.chave)"
                  class="importar-dublagem"
                  type="button"
                  title="Definir o estúdio de vários dubladores de uma vez"
                  aria-label="Estúdios em lote"
                  @click="estudiosEmLote = true"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16" /><path d="M6 20V10l6-5 6 5v10" /><path d="M10 20v-5h4v5" /></svg>
                  <span class="rotulo-acao">Estúdios em lote</span>
                </button>
                <button
                  v-if="ehAdmin && dublagens.temDublagem(midia.chave)"
                  class="importar-dublagem apagar-dublagem"
                  type="button"
                  :disabled="apagandoDublagem"
                  title="Apagar toda a dublagem deste título (e os dados importados)"
                  aria-label="Apagar dublagem"
                  @click="apagarDublagem"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                  <span class="rotulo-acao">{{ apagandoDublagem ? 'Apagando…' : 'Apagar dublagem' }}</span>
                </button>
              </div>

              <p v-if="ehAdmin && situacaoAuto" class="auto-dublagem" :class="situacaoAuto.tipo">
                <span v-if="situacaoAuto.tipo === 'buscando'" class="auto-giro" aria-hidden="true"></span>
                <span class="auto-texto">{{ situacaoAuto.texto }}</span>
                <button
                  v-if="situacaoAuto.tipo === 'erro' || situacaoAuto.tipo === 'aviso' || situacaoAuto.tipo === 'pendente'"
                  class="auto-tentar"
                  type="button"
                  @click="importarAutomaticamente(midia)"
                >Tentar agora</button>
              </p>

              <div class="busca-elenco">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <input
                  v-model="buscaElenco"
                  type="search"
                  placeholder="Buscar ator, personagem ou dublador"
                  aria-label="Buscar no elenco"
                  autocomplete="off"
                />
                <button v-if="buscaElenco" type="button" aria-label="Limpar busca" title="Limpar" @click="buscaElenco = ''">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </div>

              <div v-if="elencoSecundario.length && !buscandoElenco" class="elenco-abas" role="tablist" aria-label="Categorias do elenco">
                <button
                  class="elenco-aba"
                  :class="{ ativa: abaElenco === 'principais' }"
                  type="button"
                  role="tab"
                  :aria-selected="abaElenco === 'principais'"
                  @click="abaElenco = 'principais'"
                >Principais <span>{{ midia.elenco.length }}</span></button>
                <button
                  class="elenco-aba"
                  :class="{ ativa: abaElenco === 'demais' }"
                  type="button"
                  role="tab"
                  :aria-selected="abaElenco === 'demais'"
                  @click="abaElenco = 'demais'"
                >Demais atores <span>{{ elencoSecundario.length }}</span></button>
              </div>

              <div class="elenco">
                <CartaoPessoa
                  v-for="p in elencoAtual"
                  :key="`${abaElenco}-${p.id || p.nome + p.personagem}`"
                  :pessoa="comFotoLocal(p)"
                  :dubladores="dubladoresDe(p)"
                  :pode-editar="ehAdmin"
                  :pode-sugerir="podeSugerir"
                  @abrir="abrirAtor"
                  @ver-dubladores="atorVendo = $event"
                  @editar-dubladores="atorDublagem = $event"
                  @sugerir="atorSugerindo = $event"
                >
                  <template #extra>
                    <button
                      v-if="midia.tipo === 'serie' && p.episodios"
                      class="pessoa-extra"
                      type="button"
                      @click.stop="abrirEpisodiosPessoa(p)"
                    >
                      {{ p.episodios }} {{ p.episodios === 1 ? 'episódio' : 'episódios' }}
                    </button>
                  </template>
                </CartaoPessoa>
              </div>

              <p v-if="fonteDublagem" class="fonte-dublagem">
                Dados de dublagem:
                <a :href="fonteDublagem.url" target="_blank" rel="noopener">{{ fonteDublagem.nome }}</a>
                (CC BY-SA)
              </p>

              <p v-if="buscandoElenco && !resultadosElenco.length" class="vazio">
                Ninguém no elenco com “{{ buscaElenco.trim() }}”.
              </p>

              <div v-if="!buscandoElenco && abaElenco === 'demais' && restanteSecundario" class="elenco-mais-wrap">
                <button class="btn btn-contorno-claro" type="button" @click="qtdSecundario += 20">
                  Carregar mais ({{ Math.min(20, restanteSecundario) }})
                </button>
              </div>
            </div>
            <p v-else class="vazio">Elenco não disponível.</p>
          </section>

          <section v-else-if="aba === 'guia'" class="painel guia">
            <template v-if="midia.classificacao">
              <div class="guia-selo">{{ midia.classificacao.codigo }}</div>
              <p
                v-if="SIGNIFICADO_CLASSIFICACAO[midia.classificacao.codigo]"
                class="guia-significado"
              >
                {{ SIGNIFICADO_CLASSIFICACAO[midia.classificacao.codigo] }}
              </p>
              <p v-if="midia.classificacao.pais === 'US'" class="guia-pais">
                Classificação americana — a brasileira não foi encontrada.
              </p>
              <template v-if="midia.classificacao.descritores.length">
                <p class="guia-subtitulo">Contém:</p>
                <div class="guia-cards">
                  <div v-for="d in midia.classificacao.descritores" :key="d" class="guia-card">
                    <span class="icone">{{ iconeDescritor(d) }}</span>
                    <span>{{ d }}</span>
                  </div>
                </div>
              </template>
            </template>
            <p v-else class="vazio">Classificação indicativa não disponível.</p>
            <a
              v-if="midia.imdb"
              class="btn btn-contorno-claro guia-link"
              :href="`https://www.imdb.com/title/${midia.imdb}/parentalguide`"
              target="_blank"
              rel="noopener"
            >
              Guia completo no IMDb
            </a>
          </section>

          <section v-else class="painel avaliacoes-painel">
            <div class="avaliacoes-topo">
              <div>
                <div class="section-kicker">Comunidade</div>
                <h2>Avaliações</h2>
                <p v-if="avaliacoesVisiveis.length">{{ avaliacoesVisiveis.length }} {{ avaliacoesVisiveis.length === 1 ? 'avaliação' : 'avaliações' }} publicadas</p>
              </div>
              <div v-if="mediaAvaliacoes !== null" class="avaliacoes-media">
                <strong>{{ mediaAvaliacoes.toFixed(1) }}</strong>
                <span>média / 10</span>
              </div>
            </div>

            <div v-if="minhasAvaliacoesPublicas.length" class="avaliacoes-bloco">
              <div class="avaliacoes-bloco-titulo">
                <div class="section-kicker">Sua avaliação</div>
                <button class="btn btn-contorno-claro btn-avaliacao-editar" type="button" @click="abrirAvaliacao()">Editar</button>
              </div>
              <article v-for="item in minhasAvaliacoesPublicas" :key="`minha-${item.id}`" class="avaliacao-comunidade minha">
                <div class="avaliacao-comunidade-cabecalho">
                  <div class="avaliacao-usuario">
                    <img v-if="item.foto" :src="item.foto" alt="" loading="lazy" />
                    <div v-else class="avaliacao-avatar-vazio">●</div>
                    <div>
                      <strong>{{ item.nome }}</strong>
                      <span>{{ formatarDataAvaliacao(item.atualizadoEm) }}</span>
                    </div>
                  </div>
                  <span class="avaliacao-nota">★ {{ item.nota }}/10</span>
                </div>
                <span v-if="item.spoiler" class="avaliacao-spoiler-badge">⚠ Spoiler</span>
                <div v-if="item.spoiler && !spoilerRevelado(item.id)" class="avaliacao-spoiler-bloqueio">
                  <span class="avaliacao-spoiler-icone" aria-hidden="true">⚠</span>
                  <div>
                    <strong>Esta avaliação contém spoilers</strong>
                    <span>O conteúdo foi ocultado para não estragar a experiência.</span>
                  </div>
                  <button type="button" class="btn btn-contorno-claro avaliacao-spoiler-mostrar" @click="revelarSpoiler(item.id)">
                    Mostrar avaliação
                  </button>
                </div>
                <template v-else>
                  <div v-if="item.tags.length" class="avaliacao-tags">
                    <span v-for="tag in item.tags" :key="`${item.id}-${tag}`">{{ tag }}</span>
                  </div>
                  <p v-if="item.descricao" class="avaliacao-descricao">{{ item.descricao }}</p>
                </template>
              </article>
            </div>

            <div class="avaliacoes-bloco">
              <div class="section-kicker">Outras pessoas</div>
              <div v-if="carregandoAvaliacoes" class="avaliacoes-estado">Carregando avaliações…</div>
              <div v-else-if="erroAvaliacoes" class="avaliacoes-estado">Não foi possível carregar as avaliações agora.</div>
              <div v-else-if="outrasAvaliacoes.length" class="avaliacoes-lista">
                <article v-for="item in outrasAvaliacoes" :key="item.id" class="avaliacao-comunidade">
                  <div class="avaliacao-comunidade-cabecalho">
                    <div class="avaliacao-usuario">
                      <img v-if="item.foto" :src="item.foto" alt="" loading="lazy" />
                      <div v-else class="avaliacao-avatar-vazio">●</div>
                      <div>
                        <strong>{{ item.nome }}</strong>
                        <span>{{ formatarDataAvaliacao(item.atualizadoEm) }}</span>
                      </div>
                    </div>
                    <span class="avaliacao-nota">★ {{ item.nota }}/10</span>
                  </div>
                  <div v-if="ehAdmin" class="avaliacao-moderacao">
                    <span v-if="item.oculto" class="avaliacao-oculto-badge">Oculto pela moderação</span>
                    <button
                      type="button"
                      class="btn btn-contorno-claro avaliacao-moderar"
                      :disabled="estaModerando(item.id)"
                      @click="moderarAvaliacao(item)"
                    >
                      {{ estaModerando(item.id) ? 'Salvando…' : item.oculto ? 'Mostrar comentário' : 'Ocultar comentário' }}
                    </button>
                  </div>
                  <span v-if="item.spoiler" class="avaliacao-spoiler-badge">⚠ Spoiler</span>
                  <div v-if="item.spoiler && !spoilerRevelado(item.id)" class="avaliacao-spoiler-bloqueio">
                    <span class="avaliacao-spoiler-icone" aria-hidden="true">⚠</span>
                    <div>
                      <strong>Esta avaliação contém spoilers</strong>
                      <span>O conteúdo foi ocultado para não estragar a experiência.</span>
                    </div>
                    <button type="button" class="btn btn-contorno-claro avaliacao-spoiler-mostrar" @click="revelarSpoiler(item.id)">
                      Mostrar avaliação
                    </button>
                  </div>
                  <template v-else>
                    <div v-if="item.tags.length" class="avaliacao-tags">
                      <span v-for="tag in item.tags" :key="`${item.id}-${tag}`">{{ tag }}</span>
                    </div>
                    <p v-if="item.descricao" class="avaliacao-descricao">{{ item.descricao }}</p>
                  </template>
                </article>
              </div>
              <div v-else class="avaliacoes-vazio">
                Ainda não há outras avaliações para este título. Seja o primeiro a avaliar.
              </div>
            </div>
          </section>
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

  <AvaliarMidiaModal
    :aberto="avaliando"
    :titulo="midia?.titulo ?? ''"
    :avaliacao="avaliacaoAtual"
    @salvar="salvarAvaliacao"
    @remover="removerAvaliacao"
    @fechar="avaliando = false"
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
.barra-flutuante {
  position: sticky;
  top: calc(var(--nav-stack-offset) + 14px);
  z-index: 40;
  width: min(1180px, calc(100% - 24px));
  height: 58px;
  margin: 14px auto -72px;
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 7px;
  border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: 18px;
  background: rgba(20, 16, 10, 0.62);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(244, 237, 224, 0.06);
  transition: top 220ms ease;
}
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
.barra-acoes { display: flex; align-items: center; gap: 4px; }
/* logo do Letterboxd é colorido: sem o traço dos outros ícones */
.barra-btn.letterboxd svg { width: 24px; height: 24px; stroke: none; }
.barra-btn.letterboxd circle { mix-blend-mode: screen; }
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
.barra-titulo {
  min-width: 0;
  text-align: left;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.05em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  gap: 34px;
}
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
.poster-btn {
  position: absolute;
  bottom: 11px;
}
.poster-btn.left { left: 11px; }
.poster-btn.right { right: 11px; }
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
.notas { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.nota-extra {
  display: inline-flex; align-items: center; gap: 7px; padding: 8px 16px; border-radius: 8px;
  background: rgba(20, 16, 10, 0.44); border: 1px solid rgba(244, 237, 224, 0.1);
}
.nota-extra-valor { color: var(--cream); font-size: 16px; font-weight: 800; }
.nota-extra-valor.fresco { color: #e8664c; }
.nota-meta {
  display: inline-grid; place-items: center; min-width: 26px; height: 24px; padding: 0 4px; border-radius: 6px;
  color: #fff; font-size: 13px; font-weight: 800;
}
.nota-meta.boa { background: #54a72a; }
.nota-meta.media { background: #e2a62a; color: #231803; }
.nota-meta.ruim { background: #d43c34; }
.nota-meta.vazia { background: rgba(244, 237, 224, 0.12); color: var(--muted); }
/* quadro de nota esperando os detalhes completos */
.notas .carregando .nota-valor,
.notas .carregando .nota-extra-valor,
.notas .carregando .nota-meta { color: var(--muted); animation: nota-pulsando 1.2s ease-in-out infinite; }
@keyframes nota-pulsando { 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
  .notas .carregando .nota-valor, .notas .carregando .nota-extra-valor, .notas .carregando .nota-meta { animation: none; }
}
.nota-imdb {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 8px 16px;
  border-radius: 8px;
  background: rgba(20, 16, 10, 0.44);
  border: 1px solid rgba(244, 237, 224, 0.1);
}
.estrela,
.nota-valor { color: var(--gold); }
.estrela { font-size: 18px; }
.nota-valor { font-size: 19px; font-weight: 800; }
.nota-fonte {
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 15px;
}
/* Botões específicos desta tela.
   Mantém as classes legadas usadas pelo template enquanto o sistema
   global de botões é migrado gradualmente. */
.btn-ouro {
  background: var(--gold);
  color: #231803;
  border: 0;
}

.btn-contorno-claro {
  background: none;
  color: var(--cream);
  border: 1px solid rgba(244, 237, 224, 0.26);
}

.btn-contorno-claro:hover {
  border-color: var(--teal);
  color: var(--teal);
}

.btn-hoje {
  background: none;
  color: var(--gold);
  border: 1px solid rgba(232, 184, 75, 0.45);
  border-radius: 999px;
}

.btn-hoje.feito {
  background: var(--gold);
  color: #231803;
}

.btn-assistido {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.btn-assistido svg {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.btn-assistido.feito svg {
  opacity: 1;
}

.btn-avaliar {
  border: 1px solid rgba(242, 194, 70, 0.38);
  background: rgba(242, 194, 70, 0.07);
  color: var(--gold);
}
.btn-avaliar:hover,
.btn-avaliar.feito {
  background: rgba(242, 194, 70, 0.14);
  border-color: rgba(242, 194, 70, 0.6);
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
.section-kicker {
  margin-bottom: 12px;
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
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
.episodios-cabecalho {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}
.episodios-cabecalho h2 {
  margin: -2px 0 0;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.65rem;
  line-height: 1.05;
}
.progresso-episodios {
  color: var(--teal);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  white-space: nowrap;
}
.episodios-cabecalho-acoes {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}
.temporada-marcar-todos {
  border: 1px solid rgba(111, 168, 160, 0.38);
  border-radius: 999px;
  background: rgba(111, 168, 160, 0.06);
  color: var(--teal);
  padding: 8px 12px;
  font-family: var(--ui);
  font-size: 9px;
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
.temporadas-wrap {
  position: relative;
  min-width: 0;
  margin-bottom: 8px;
}
.seletor-temporada { margin-bottom: 16px; }
.temporadas-seta {
  position: absolute;
  top: 2px;
  z-index: 2;
  width: 38px;
  height: 36px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  color: var(--cream);
  cursor: pointer;
}
.temporadas-seta svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* degradê: a seta fica por cima das temporadas sem cortar o texto de forma seca */
.temporadas-seta.esquerda {
  left: 0;
  justify-content: start;
  background: linear-gradient(90deg, var(--ink) 55%, rgba(20, 16, 10, 0));
}
.temporadas-seta.direita {
  right: 0;
  justify-content: end;
  background: linear-gradient(270deg, var(--ink) 55%, rgba(20, 16, 10, 0));
}
.temporadas-seta:hover {
  color: var(--gold);
}
.temporadas-trilho {
  position: relative;
  min-width: 0;
  max-width: 100%;
  display: flex;
  gap: 8px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  padding: 2px 0 8px;
}
.temporadas-trilho::-webkit-scrollbar { display: none; }
.temporada-btn {
  flex: 0 0 auto;
  border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.03);
  color: var(--muted);
  font-family: var(--ui);
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 9px 13px;
  text-transform: uppercase;
  cursor: pointer;
}
.temporada-btn small {
  margin-left: 5px;
  font-size: 9px;
  opacity: 0.65;
}
.temporada-btn.ativa {
  background: var(--gold);
  border-color: var(--gold);
  color: #231803;
}
.episodios-lista {
  display: grid;
  gap: 12px;
}
.episodio-item {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 16px;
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
  border-color: rgba(232, 184, 75, 0.72);
  box-shadow: 0 0 0 2px rgba(232, 184, 75, 0.14), 0 14px 36px rgba(0, 0, 0, 0.24);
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
  padding: 5px 7px;
  border-radius: 7px;
  background: var(--teal);
  color: #0e1a18;
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.1em;
}
.episodio-corpo {
  padding: 14px 16px 14px 0;
  text-align: left;
}
.episodio-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  color: var(--muted);
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.episodio-corpo h3 {
  margin: 7px 0 5px;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.15rem;
}
.episodio-corpo p {
  margin: 0;
  color: rgba(246, 239, 221, 0.66);
  font-size: 12.5px;
  line-height: 1.62;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.episodio-titulo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 7px 0 5px;
}
.episodio-titulo h3 {
  margin: 0;
  min-width: 0;
}
.episodio-olho {
  flex: 0 0 auto;
  margin: 0;
}
.episodio-olho.on {
  background: var(--teal);
}
.episodio-olho .check {
  stroke: #0e1a18;
  stroke-width: 2.6;
}
.episodio-acoes {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}
.episodio-nota {
  color: var(--gold);
  font-size: 10px;
  font-weight: 800;
}
.episodio-visto {
  margin-left: auto;
  background: none;
  border: 1px solid rgba(111, 168, 160, 0.4);
  color: var(--teal);
  padding: 8px 12px;
  font-size: 9.5px;
  letter-spacing: 0.08em;
}
.episodio-visto:hover {
  border-color: var(--teal);
  background: rgba(111, 168, 160, 0.07);
}
.episodio-visto.feito {
  background: var(--teal);
  border-color: var(--teal);
  color: #0e1a18;
}
.episodio-esqueleto {
  min-height: 132px;
}
.episodios-vazio {
  margin: 12px 0 0;
  padding: 18px;
  border: 1px dashed rgba(244, 237, 224, 0.12);
  border-radius: 14px;
  color: var(--muted);
  font-size: 12px;
  text-align: left;
}

.acoes-secundarias {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 24px;
}
.btn-trocar {
  background: none;
  color: var(--muted);
  border: 1px solid rgba(244, 237, 224, 0.22);
}
.btn-trocar:hover { color: var(--cream); border-color: var(--cream); }
.btn-trocar svg {
  width: 13px;
  height: 13px;
  stroke: currentColor;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -2px;
  margin-right: 5px;
}
.btn-trocar.girando { opacity: 0.55; }
.btn-trocar.girando svg { animation: girar 0.7s linear infinite; }
.situacao {
  margin: 13px 0 0;
  min-height: 14px;
  color: var(--teal);
  font-size: 10.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.direcao { color: var(--muted); font-size: 13px; margin: 0 0 18px; }
.direcao b { color: var(--cream); }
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
.elenco-secao { margin-top: 6px; }
.elenco-cabecalho { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 12px; margin-bottom: 16px; }
.elenco-cabecalho > div:first-child { margin-right: auto; }
.apagar-dublagem:hover:not(:disabled) { color: #d98a78 !important; border-color: rgba(217, 138, 120, 0.6) !important; }
.apagar-dublagem:hover:not(:disabled) svg { stroke: #d98a78; }
.importar-dublagem {
  display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto;
  padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(232, 184, 75, 0.45);
  background: rgba(232, 184, 75, 0.06); color: var(--gold);
  font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer;
}
.importar-dublagem:hover { background: rgba(232, 184, 75, 0.14); }
.importar-dublagem svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
/* mobile: ações do elenco só com ícone (o nome fica no title/aria-label) */
@media (max-width: 560px) {
  .importar-dublagem { width: 38px; height: 38px; padding: 0; justify-content: center; }
  .importar-dublagem svg { width: 16px; height: 16px; }
  .importar-dublagem .rotulo-acao { display: none; }
  .elenco-cabecalho { flex-wrap: nowrap; align-items: center; }
}
.auto-dublagem {
  display: flex; align-items: center; gap: 8px; margin: -4px 0 14px; padding: 8px 12px;
  border-radius: 12px; border: 1px solid rgba(244, 237, 224, 0.1); background: rgba(244, 237, 224, 0.03);
  color: var(--muted); font-size: 11.5px; line-height: 1.4;
}
.auto-dublagem.ok { border-color: rgba(111, 168, 160, 0.4); color: var(--teal); }
.auto-dublagem.buscando { border-color: rgba(232, 184, 75, 0.4); color: var(--gold); }
.auto-dublagem.aviso { border-color: rgba(232, 184, 75, 0.3); }
.auto-dublagem.erro { border-color: rgba(217, 138, 120, 0.45); color: #d98a78; }
.auto-texto { flex: 1; min-width: 0; }
.auto-tentar {
  flex: 0 0 auto; padding: 5px 10px; border-radius: 999px; border: 1px solid currentColor;
  background: none; color: inherit; font-family: var(--ui); font-size: 10.5px; font-weight: 700; cursor: pointer;
}
.auto-tentar:hover { background: rgba(244, 237, 224, 0.06); }
.auto-giro {
  width: 12px; height: 12px; flex: 0 0 auto; border-radius: 50%;
  border: 2px solid rgba(232, 184, 75, 0.3); border-top-color: var(--gold); animation: girar 0.8s linear infinite;
}
.fonte-dublagem { margin: 14px 2px 0; color: var(--muted); font-size: 11px; }
.fonte-dublagem a { color: var(--gold); }
.elenco-cabecalho h2 { margin: 4px 0 0; font-family: var(--display); font-size: 1.55rem; line-height: 1.05; }
.elenco { display: grid; gap: 10px; }
.pessoa {
  display: flex;
  width: 100%;
  font: inherit;
  color: inherit;
  cursor: pointer;
  text-align: left;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border-radius: 14px;
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.06);
}
.pessoa:hover {
  border-color: rgba(232, 184, 75, 0.46);
  background: rgba(232, 184, 75, 0.07);
}
.pessoa img, .sem-foto {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  object-fit: cover;
  flex: 0 0 auto;
  background: var(--ink-2);
  display: grid;
  place-items: center;
}
.pessoa-info { min-width: 0; flex: 1; }
.pessoa-titulo { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
.nome { display: block; min-width: 0; font-family: var(--ui); font-size: 13px; line-height: 1.2; font-weight: 700; }
.pessoa-episodios { flex: 0 0 auto; color: var(--muted); font-family: inherit; font-size: 11px; line-height: 1; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
.personagem { display: block; margin-top: 3px; color: var(--muted); font-family: var(--ui); font-size: 10.5px; line-height: 1.3; }
.dublador { font-weight: 400; color: var(--muted); }
.dublador > span { color: var(--cream); font-weight: 700; }
.dublador-link { cursor: pointer; text-decoration: underline; text-decoration-color: rgba(232, 184, 75, 0.5); text-underline-offset: 2px; }
.dublador-link:hover { color: var(--gold); }
.dublador-editar {
  flex: 0 0 auto; display: grid; place-items: center; width: 30px; height: 30px;
  border-radius: 50%; border: 1px solid rgba(244, 237, 224, 0.12); cursor: pointer;
}
.dublador-editar:hover { border-color: var(--gold); }
.dublador-editar:hover svg { stroke: var(--gold); }
.dublador-editar svg {
  width: 15px; height: 15px; fill: none; stroke: var(--muted);
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.dublador-ver { position: relative; border-color: rgba(232, 184, 75, 0.4); }
.dublador-ver svg { stroke: var(--gold); }
.dublador-qtd {
  position: absolute; top: -5px; right: -5px; min-width: 15px; height: 15px; padding: 0 3px;
  border-radius: 999px; background: var(--gold); color: #231803;
  font-size: 9px; font-weight: 800; line-height: 15px; text-align: center;
}
.dublador-mais {
  display: inline-block; margin-left: 4px; padding: 1px 7px; border-radius: 999px;
  border: 1px solid rgba(232, 184, 75, 0.5); color: var(--gold);
  font-size: 10.5px; font-weight: 700; cursor: pointer;
}
.dublador-mais:hover { background: rgba(232, 184, 75, 0.12); }
.sem-foto svg {
  width: 20px; height: 20px; fill: none; stroke: var(--muted);
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.busca-elenco {
  display: flex; align-items: center; gap: 8px; margin-bottom: 12px; padding: 0 6px 0 14px;
  border: 1px solid rgba(244, 237, 224, 0.12); border-radius: 999px; background: rgba(244, 237, 224, 0.04);
}
.busca-elenco:focus-within { border-color: rgba(232, 184, 75, 0.55); }
.busca-elenco svg {
  width: 15px; height: 15px; flex: 0 0 auto; fill: none; stroke: var(--muted);
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.busca-elenco input {
  flex: 1; min-width: 0; padding: 11px 0; border: 0; outline: none; background: none;
  color: var(--cream); font-family: var(--ui); font-size: 13px;
}
.busca-elenco input::-webkit-search-cancel-button { display: none; }
.busca-elenco button {
  display: grid; place-items: center; width: 28px; height: 28px; padding: 0;
  border: 0; border-radius: 50%; background: none; cursor: pointer;
}
.busca-elenco button:hover svg { stroke: var(--cream); }
.elenco-abas { display: flex; gap: 8px; margin-bottom: 14px; overflow-x: auto; scrollbar-width: none; }
.elenco-abas::-webkit-scrollbar { display: none; }
.elenco-aba {
  flex: 0 0 auto; min-height: 40px; padding: 8px 16px;
  border: 1px solid rgba(244,237,224,0.1); border-radius: 999px;
  background: rgba(244,237,224,0.035); color: var(--muted);
  font: inherit; font-size: 12px; font-weight: 800; letter-spacing: 0.04em;
  cursor: pointer; white-space: nowrap;
}
.elenco-aba span { margin-left: 4px; opacity: 0.72; }
.elenco-aba:hover { background: rgba(244,237,224,0.07); color: var(--cream); }
.elenco-aba.ativa { color: var(--cream); border-color: rgba(232,184,75,0.42); background: rgba(232,184,75,0.1); }
.elenco-mais-wrap { display: flex; justify-content: center; margin-top: 18px; }
.pessoa-seta {
  width: 17px;
  height: 17px;
  flex: 0 0 auto;
  fill: none;
  stroke: var(--muted);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.vazio { color: var(--muted); font-size: 12px; margin: 12px 0 0; }
.guia { text-align: center; }
.guia-selo {
  display: inline-grid;
  place-items: center;
  min-width: 56px;
  height: 56px;
  padding: 0 10px;
  border-radius: 14px;
  border: 2px solid var(--gold);
  color: var(--gold);
  font-family: var(--display);
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 12px;
}
.guia-significado { font-size: 14px; font-weight: 600; margin: 0 0 6px; }
.guia-pais { color: var(--muted); font-size: 11px; margin: 0; }
.guia-subtitulo { margin: 18px 0 10px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.guia-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.guia-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.04);
  border: 1px solid rgba(244, 237, 224, 0.08);
  text-align: left;
  font-size: 12px;
  font-weight: 600;
}
.guia-card .icone { font-size: 20px; }
.guia-link { display: inline-flex; margin-top: 18px; }
.avaliacoes-painel { max-width: 900px; margin: 0 auto; }
.avaliacoes-topo { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 28px; }
.avaliacoes-topo h2 { margin: 3px 0 4px; font-family: var(--display); font-size: 2rem; line-height: 1; }
.avaliacoes-topo p { margin: 0; color: var(--muted); font-size: 12px; }
.avaliacoes-media { display: flex; align-items: baseline; gap: 8px; padding: 10px 14px; border: 1px solid rgba(242,194,70,0.22); border-radius: 14px; background: rgba(242,194,70,0.06); color: var(--gold); }
.avaliacoes-media strong { font-family: var(--display); font-size: 1.55rem; }
.avaliacoes-media span { color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; }
.avaliacoes-bloco + .avaliacoes-bloco { margin-top: 28px; }
.avaliacoes-bloco-titulo { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.btn-avaliacao-editar { margin: 0; padding: 7px 12px; font-size: 10px; }
.avaliacoes-lista { display: grid; gap: 10px; }
.avaliacao-comunidade { padding: 16px 18px; border: 1px solid rgba(244,237,224,0.08); border-radius: 15px; background: rgba(244,237,224,0.025); }
.avaliacao-comunidade.minha { border-color: rgba(242,194,70,0.24); background: rgba(242,194,70,0.045); }
.avaliacao-comunidade-cabecalho { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.avaliacao-usuario { display: flex; align-items: center; gap: 10px; min-width: 0; }
.avaliacao-usuario img, .avaliacao-avatar-vazio { width: 40px; height: 40px; flex: 0 0 auto; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; color: var(--muted); }
.avaliacao-usuario strong { display: block; font-size: 13px; }
.avaliacao-usuario span { display: block; margin-top: 3px; color: var(--muted); font-size: 10px; }
.avaliacao-nota { flex: 0 0 auto; color: var(--gold); font-size: 12px; font-weight: 800; white-space: nowrap; }
.avaliacao-moderacao { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.avaliacao-oculto-badge { padding: 5px 9px; border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px; color: var(--muted); font-size: 9px; font-weight: 700; }
.avaliacao-moderar { padding: 7px 10px; font-size: 9px; }
.avaliacao-spoiler-badge {
  display: inline-flex;
  align-items: center;
  margin-top: 12px;
  padding: 5px 9px;
  border: 1px solid rgba(242,194,70,0.2);
  border-radius: 999px;
  background: rgba(242,194,70,0.06);
  color: var(--gold);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.avaliacao-spoiler-bloqueio {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  padding: 14px;
  border: 1px dashed rgba(242,194,70,0.24);
  border-radius: 13px;
  background: rgba(242,194,70,0.045);
}
.avaliacao-spoiler-icone {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: rgba(242,194,70,0.1);
  color: var(--gold);
  font-size: 16px;
}
.avaliacao-spoiler-bloqueio strong { display: block; color: var(--cream); font-size: 11px; }
.avaliacao-spoiler-bloqueio > div span { display: block; margin-top: 3px; color: var(--muted); font-size: 10px; line-height: 1.45; }
.avaliacao-spoiler-mostrar { margin-left: auto; flex: 0 0 auto; padding: 8px 11px; font-size: 9px; }
.avaliacao-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.avaliacao-tags span { padding: 5px 9px; border: 1px solid rgba(242,194,70,0.18); border-radius: 999px; background: rgba(242,194,70,0.06); color: var(--gold); font-size: 10px; font-weight: 700; }
.avaliacao-descricao { margin: 12px 0 0; color: var(--cream); font-size: 12px; line-height: 1.6; white-space: pre-wrap; }
.avaliacoes-estado, .avaliacoes-vazio { padding: 24px 12px; border: 1px dashed rgba(244,237,224,0.12); border-radius: 15px; color: var(--muted); text-align: center; font-size: 12px; }
.detalhe-erro .btn { margin-top: 18px; }
@media (max-width: 560px) {
  .avaliacao-spoiler-bloqueio { align-items: flex-start; flex-wrap: wrap; }
  .avaliacao-spoiler-mostrar { margin-left: 46px; }
}
@keyframes girar { to { transform: rotate(360deg); } }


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
.pessoa-episodios-botao {
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  /* "font: inherit" zerava o tamanho definido em .pessoa-episodios */
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  cursor: pointer;
}
.pessoa-episodios-botao:hover { color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }
body.modal-aberto { overflow: hidden; }

@media (max-width: 760px) {
  .barra-flutuante { margin-bottom: -72px; }
  .hero { min-height: auto; padding: 98px 16px 34px; }
  .hero-inner { grid-template-columns: 1fr; gap: 20px; align-items: center; }
  .poster-wrap { width: min(190px, 54vw); margin: 0 auto; }
  .poster { width: 100%; }
  .hero-info { text-align: left; }
  .hero-meta, .hero-actions { justify-content: flex-start; }
  .top-grid { grid-template-columns: 1fr; gap: 24px; }
  .onde-assistir { text-align: left; }
  .tags { justify-content: flex-start; }
  .acoes-secundarias { justify-content: flex-start; }
  .acoes-secundarias .btn-ouro { text-align: center; }
  .episodios-cabecalho { align-items: flex-start; flex-direction: column; gap: 10px; }
  .episodios-cabecalho-acoes { justify-content: flex-start; width: 100%; }
  .episodio-item { grid-template-columns: 1fr; gap: 0; }
  .episodio-capa { min-height: 170px; }
  .episodio-capa img, .episodio-capa-vazia { min-height: 170px; }
  .episodio-corpo { padding: 14px 15px 16px; }
  .episodio-acoes { align-items: flex-start; flex-wrap: wrap; }
  .episodio-visto { margin-left: 0; width: 100%; justify-content: center; text-align: center; }
  .episodio-visto { display: inline-flex; align-items: center; justify-content: center; }
  .credito-linha { grid-template-columns: 1fr; gap: 7px; }
  .credito-rotulo { padding-top: 0; }
  .elenco { grid-template-columns: 1fr; }

  /* Elenco no celular: nome, personagem e dublador em linhas próprias;
     episódios viram uma linha pequena embaixo do nome */
  .pessoa { gap: 10px; padding: 10px 8px 10px 10px; }
  .pessoa img, .sem-foto { width: 44px; height: 44px; }
  .pessoa-titulo { flex-direction: column; align-items: flex-start; gap: 2px; }
  .nome { font-size: 13.5px; }
  .dublador { display: block; margin-top: 4px; font-size: 11.5px; line-height: 1.35; }
  .dublador-sep { display: none; }
  .pessoa-episodios, .pessoa-episodios-botao { font-size: 10px; letter-spacing: 0.06em; }
  .personagem { order: 1; }
  .dublador-editar { width: 28px; height: 28px; }
  .dublador-editar svg { width: 13px; height: 13px; }
  .pessoa-seta { width: 14px; height: 14px; }
  .modal-episodios-backdrop { padding: 12px; place-items: end center; }
  .modal-episodios { max-height: 88vh; border-radius: 18px 18px 0 0; }
  .modal-episodios-cabecalho { padding: 18px 18px 14px; }
  .modal-episodios-corpo { padding: 12px 18px 18px; }
  .modal-episodio-item { grid-template-columns: 62px minmax(0, 1fr); }
  .modal-episodio-personagem { grid-column: 2; max-width: none; text-align: left; }

}

@media (max-width: 500px) {
  .barra-flutuante { top: 9px; width: calc(100% - 16px); height: 54px; grid-template-columns: 38px minmax(0, 1fr) 38px; }
  .barra-btn { width: 38px; height: 38px; }
  .hero { padding-top: 86px; }
  .conteudo { width: min(100% - 24px, 1040px); }
  .abas { top: 72px; }
  .acoes-secundarias .btn { flex: 1 1 auto; justify-content: center; }
  .avaliacoes-topo { align-items: flex-start; flex-direction: column; gap: 14px; }
  .avaliacoes-media { align-self: stretch; justify-content: center; }
  .avaliacao-comunidade-cabecalho { align-items: flex-start; }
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
  transition: width 0.4s ease;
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
/* progresso em cada temporada */
.temporada-btn {
  position: relative;
  overflow: hidden;
}
.temporada-btn .temporada-ok {
  color: var(--teal);
  font-size: 11px;
  opacity: 1;
}
.temporada-btn.ativa .temporada-ok {
  color: #231803;
}
.temporada-barra {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 3px;
  height: 2px;
  border-radius: 2px;
  background: rgba(244, 237, 224, 0.15);
  overflow: hidden;
}
.temporada-barra span {
  display: block;
  height: 100%;
  background: var(--teal);
}
.temporada-btn.ativa .temporada-barra {
  background: rgba(35, 24, 3, 0.2);
}
.temporada-btn.ativa .temporada-barra span {
  background: #231803;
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
