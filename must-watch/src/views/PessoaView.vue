<script setup>
import { origemFoto } from '@/utils/origemFoto'
import ModalSolicitarRemocao from '@/components/ModalSolicitarRemocao.vue'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { seoPessoa } from '@/utils/seo'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { detalhesAtor, imagem, resumoSerie } from '@/services/tmdb'
import ModalEpisodiosPessoa from '@/components/ModalEpisodiosPessoa.vue'
import ModalBase from '@/components/ModalBase.vue'
import ModalTransferirDublagens from '@/components/ModalTransferirDublagens.vue'
import ModalComplementoPessoa from '@/components/ModalComplementoPessoa.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'
import FiltroTipo from '@/components/FiltroTipo.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import ModalBiografia from '@/components/ModalBiografia.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { ehIdLocal, idDaPessoa } from '@/utils/pessoaLocal'
import { rotuloTemporadas } from '@/utils/temporadas'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useSincronizarPessoa } from '@/composables/useSincronizarPessoa'
import { useNaoDublador } from '@/composables/useNaoDublador'

// Página de pessoa do TMDB. A mesma tela serve /ator/:id e /diretor/:id;
// o papel muda o rótulo, a aba que abre primeiro e a ordem das abas.
const props = defineProps({
  papel: { type: String, default: 'ator' }, // ator | diretor
})
const ehDiretor = props.papel === 'diretor'
const ROTULO_PAPEL = ehDiretor ? 'Diretor' : 'Ator'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const config = useConfigStore()
const conta = useContaStore()
const dublagensStore = useDublagensStore()
const pessoasStore = usePessoasStore()
const dublagens = ref([])          // obras em que esta pessoa DUBLOU alguém
// legenda com a origem da foto exibida (TMDB, Dublagem Wiki ou o site do link)
const creditoFoto = computed(() => origemFoto(pessoa.value?.foto))
// pedido de remoção/correção (qualquer visitante)
const pedindoRemocao = ref(false)
function aoEnviarRemocao() {
  pedindoRemocao.value = false
  ui.avisar('Pedido enviado ✓ Será analisado em breve.')
}
// biografia montada com os trabalhos cadastrados (botão "Gerar" no modal; só admin abre)
const biografiaGerada = computed(() => descricaoDublador(pessoa.value?.nome, dublagens.value))
const perfilDublador = ref(null)
const salvandoPerfilDublador = ref(false)
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

/* Admin: desativar a pessoa nas buscas de dublador (homônimos, duplicados) */
const desativada = computed(() => pessoasStore.estaDesativada(route.params.id))
const alternandoDesativada = ref(false)
watch(ehAdmin, (sim) => { if (sim) pessoasStore.carregarDesativadas() }, { immediate: true })
async function alternarDesativada() {
  if (alternandoDesativada.value || !pessoa.value) return
  const desativar = !desativada.value
  if (desativar && !(await ui.confirmar({
    grupo: 'Dublador',
    titulo: `Desativar ${pessoa.value.nome}?`,
    mensagem: 'A pessoa deixa de aparecer nas buscas de dublador e as importações não ligam mais dublagens a ela. As dublagens já salvas não mudam, e dá para reativar aqui mesmo.',
    confirmar: 'Desativar',
    perigo: true,
  }))) return
  alternandoDesativada.value = true
  try {
    const ok = await pessoasStore.definirDesativada(route.params.id, pessoa.value.nome, desativar)
    ui.avisar(ok ? (desativar ? 'Desativado: não aparece mais nas buscas' : 'Reativado nas buscas') : 'Não foi possível alterar agora')
  } finally {
    alternandoDesativada.value = false
  }
}
/* Admin: o "⋮" ao lado do nome abre a folha com todas as ações */
const menuAdmin = ref(false)
const ocupadoAdmin = computed(() => Boolean(
  alternandoDesativada.value || excluindoDublador.value || sincronizando.value || marcandoNaoDublador.value,
))
const opcoesAdmin = computed(() => [
  { id: 'editar', icone: 'editar', rotulo: 'Editar', descricao: 'Foto, biografia, datas e perfil de dublador' },
  {
    id: 'desativar',
    icone: 'desativar',
    rotulo: desativada.value ? 'Reativar nas buscas' : 'Desativar nas buscas',
    descricao: desativada.value ? 'Volta a aparecer nas buscas de dublador' : 'Some das buscas de dublador (homônimo, duplicado)',
  },
  !semTmdb.value && { id: 'sincronizar', icone: 'sincronizar', rotulo: 'Sincronizar dados', descricao: 'Busca nome e foto no TMDB e atualiza as dublagens' },
  !semTmdb.value && dublagens.value.length && {
    id: 'nao-dublador', icone: 'nao-dublador', rotulo: 'Não é dublador',
    descricao: 'Ator ligado por engano: as dublagens vão para uma pessoa do app com o mesmo nome',
  },
  dublagens.value.length && {
    id: 'excluir', icone: 'excluir', rotulo: 'Excluir dublador',
    descricao: 'Dublador que não existe, criado por engano; não dá para desfazer', perigo: true,
  },
].filter(Boolean))
function escolherAdmin(acao) {
  if (acao === 'editar') completando.value = true
  else if (acao === 'desativar') alternarDesativada()
  else if (acao === 'sincronizar') sincronizarComTmdb()
  else if (acao === 'nao-dublador') naoEDublador()
  else if (acao === 'excluir') excluirDublador()
}

/* Admin: "não é dublador" — ver useNaoDublador. Aqui só limpa as abas de dublagem */
const { marcando: marcandoNaoDublador, marcarNaoDublador } = useNaoDublador()
async function naoEDublador() {
  if (!pessoa.value) return
  const titulos = new Set(dublagens.value.map((d) => d.chave)).size
  const resultado = await marcarNaoDublador({ id: id.value, nome: pessoa.value.nome }, titulos)
  if (resultado) {
    dublagens.value = []
    perfilDublador.value = null
  }
}

/* Admin: excluir o dublador de todas as dublagens (ex.: pessoa inventada pela importação) */
const excluindoDublador = ref(false)
async function excluirDublador() {
  if (excluindoDublador.value || !pessoa.value) return
  const total = dublagens.value.length
  if (!(await ui.confirmar({
    grupo: 'Dublador',
    titulo: `Excluir ${pessoa.value.nome} das dublagens?`,
    mensagem: `Ele sai de ${total} ${total === 1 ? 'dublagem' : 'dublagens'} e do índice de dubladores${semTmdb.value ? ', e some da busca' : ''}. Os atores ficam sem esse dublador. Não dá para desfazer.`,
    confirmar: 'Excluir',
    perigo: true,
  }))) return
  excluindoDublador.value = true
  try {
    const resultado = await dublagensStore.excluirDublador(route.params.id)
    if (!resultado) {
      ui.avisar('Não foi possível excluir agora')
      return
    }
    ui.avisar(`${pessoa.value.nome} excluído de ${resultado.obras.length} ${resultado.obras.length === 1 ? 'dublagem' : 'dublagens'}`)
    dublagens.value = []
    if (semTmdb.value) router.back()
  } finally {
    excluindoDublador.value = false
  }
}

const ehDublador = computed(() => dublagens.value.length > 0 || Boolean(perfilDublador.value))
// Situação: sua escolha marcada como "Meu" prevalece; senão, falecido pela data;
// senão a situação escolhida (complemento ou perfil antigo de dublador); senão em atividade
const situacao = computed(() => {
  const extra = complemento.value || {}
  const p = perfilDublador.value || {}
  if (extra.sobrepor?.includes('situacao') && extra.situacao) return extra.situacao
  if (pessoa.value?.falecimento) return 'falecido'
  const escolhida = extra.situacao || p.situacao || (p.falecido === true ? 'falecido' : null)
  return escolhida || 'ativo'
})
const falecido = computed(() => situacao.value === 'falecido')
const ROTULO_SITUACAO = { ativo: 'Em atividade', aposentado: 'Aposentado', falecido: 'Falecido' }
const podeApoiarDublador = computed(() => Boolean(perfilDublador.value?.urlApoio) && !falecido.value)
const dubladoresDoAtor = ref([])   // obras em que esta pessoa FOI dublada
// aba na URL (?aba=dublados): voltar para a página reabre a mesma aba.
// Padrão: atuação (direção, para diretor); para pessoa só do app (sem TMDB), atores dublados.
const ABAS_PESSOA = ['atuacao', 'direcao', 'producao', 'roteiro', 'eleMesmo', 'outros', 'dubladores', 'dublados', 'titulos']
const abaPadrao = ehDiretor ? 'direcao' : 'atuacao'
const abaPessoa = useAbaNaUrl({ validas: ABAS_PESSOA, padrao: () => (ehIdLocal(route.params.id) ? 'dublados' : abaPadrao) })

/* Aba Dubladores: agrupa por dublador; cada um lista as obras em que fez a voz */
const vozesDoAtor = computed(() => {
  const grupos = new Map()
  for (const obra of dubladoresDoAtor.value) {
    for (const d of obra.lista || []) {
      // com TMDB: id numérico; sem TMDB: id local "mw-nome" (tem página no app)
      const idPessoa = idDaPessoa(d)
      const chaveDublador = `id:${idPessoa}`
      const grupo = grupos.get(chaveDublador) || { chave: chaveDublador, id: idPessoa, nome: d.nome, foto: d.foto || null, legenda: 'Voz de', obras: [] }
      if (!grupo.foto && d.foto) grupo.foto = d.foto
      grupo.obras.push({ ...obra, estudio: d.estudio || null, temporadas: d.temporadas || [], observacao: d.observacao || null })
      grupos.set(chaveDublador, grupo)
    }
  }
  // quem dublou mais vezes aparece primeiro; sem foto, usa a do complemento local
  return [...grupos.values()]
    .map((g) => ({ ...g, foto: pessoasStore.fotoFinal(g.id, g.foto) }))
    .sort((a, b) => b.obras.length - a.obras.length || a.nome.localeCompare(b.nome, 'pt-BR'))
})

/* Aba Atores dublados: agrupa por ator; cada um lista as obras em que esta pessoa fez a voz dele */
const atoresDublados = computed(() => {
  const grupos = new Map()
  for (const d of dublagens.value) {
    const chaveAtor = `id:${d.atorId}`
    const grupo = grupos.get(chaveAtor) || {
      chave: chaveAtor, id: d.atorId || null, nome: d.atorNome || 'Ator', foto: d.atorFoto || null,
      legenda: 'Dublado por', obras: [],
    }
    if (!grupo.foto && d.atorFoto) grupo.foto = d.atorFoto
    grupo.obras.push(d)
    grupos.set(chaveAtor, grupo)
  }
  return [...grupos.values()].map((g) => ({ ...g, foto: pessoasStore.fotoFinal(g.id, g.foto) })).sort((a, b) => b.obras.length - a.obras.length || a.nome.localeCompare(b.nome, 'pt-BR'))
})

/*
 * Aba Títulos dublados: o caminho contrário — agrupa por obra; cada uma lista
 * os atores que esta pessoa dublou nela (abre no modal).
 */
const tipoTitulos = ref('todos') // todos | filme | serie

const titulosDublados = computed(() => {
  const grupos = new Map()
  for (const d of dublagens.value) {
    const grupo = grupos.get(d.chave) || {
      chave: d.chave, id: d.id, tipo: d.tipo, titulo: d.titulo, poster: d.poster, ano: d.ano, atores: [],
    }
    if (!grupo.poster && d.poster) grupo.poster = d.poster
    grupo.atores.push({
      id: d.atorId || null, nome: d.atorNome || 'Ator', foto: d.atorFoto || null,
      personagem: d.personagem || null, estudio: d.estudio || null, temporadas: d.temporadas || [],
      observacao: d.observacao || null,
    })
    grupos.set(d.chave, grupo)
  }
  return [...grupos.values()]
})

/* Busca + "Carregar mais", igual nas três abas de dublagem */
const listaVozes = useListaPesquisavel(vozesDoAtor, {
  textoDe: (v) => [v.nome, ...v.obras.flatMap((o) => [o.titulo, o.personagem])],
})
const listaDublados = useListaPesquisavel(atoresDublados, {
  textoDe: (v) => [v.nome, ...v.obras.flatMap((o) => [o.titulo, o.personagem])],
})
const listaTitulos = useListaPesquisavel(titulosDublados, {
  textoDe: (t) => [t.titulo, ...t.atores.flatMap((a) => [a.nome, a.personagem])],
  filtro: (t) => tipoTitulos.value === 'todos' || t.tipo === tipoTitulos.value,
})
watch(tipoTitulos, () => listaTitulos.voltarAoInicio())

const resumoAtores = (t) => {
  const [primeiro, ...outros] = t.atores
  const nome = primeiro.personagem ? `${primeiro.nome} como ${primeiro.personagem}` : primeiro.nome
  const base = primeiro.observacao ? `${nome} (${primeiro.observacao})` : nome
  return outros.length ? `${base} +${outros.length}` : base
}

/* Modal com os atores que esta pessoa dublou numa obra */
const tituloAberto = ref(null)
const fotoAtor = (a) => pessoasStore.fotoFinal(a.id, a.foto)
function abrirAtorDoTitulo(a) {
  if (!a.id) return
  tituloAberto.value = null
  abrirPessoa(a.id)
}
function abrirObraDoTitulo(t) {
  tituloAberto.value = null
  ui.abrirDetalhes(t)
}
watch(tituloAberto, (t) => {
  const ids = (t?.atores || []).map((a) => a.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
})

// fotos de complemento local para quem aparece sem foto nas abas de dublagem
watch([vozesDoAtor, atoresDublados], ([vozes, atores]) => {
  const ids = [...vozes, ...atores].map((g) => g.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
})

const creditosPessoa = computed(() => pessoa.value?.creditos || {})
// a ordem aqui é a ordem das abas: o papel da página vem primeiro
const rotulosCreditosPessoa = {
  ...(ehDiretor ? { direcao: 'Direção', atuacao: 'Atuação' } : { atuacao: 'Atuação', direcao: 'Direção' }),
  producao: 'Produção',
  roteiro: 'Roteiro',
  eleMesmo: 'Ele mesmo',
  outros: 'Outros',
}
const abasPessoa = computed(() => {
  const creditos = Object.entries(rotulosCreditosPessoa).map(([id, rotulo]) => {
    const total = creditosPessoa.value[id]?.length || 0
    return total ? { id, rotulo, total } : null
  }).filter(Boolean)

  // Dubladores fica sempre como a segunda aba, logo após Atuação, quando houver créditos.
  const indiceAtuacao = creditos.findIndex((aba) => aba.id === 'atuacao')
  if (indiceAtuacao >= 0 && vozesDoAtor.value.length) {
    creditos.splice(indiceAtuacao + 1, 0, {
      id: 'dubladores',
      rotulo: 'Dubladores',
      total: vozesDoAtor.value.length,
    })
  } else if (vozesDoAtor.value.length) {
    creditos.unshift({
      id: 'dubladores',
      rotulo: 'Dubladores',
      total: vozesDoAtor.value.length,
    })
  }

  creditos.push(
    atoresDublados.value.length && { id: 'dublados', rotulo: 'Atores dublados', total: atoresDublados.value.length },
    titulosDublados.value.length && { id: 'titulos', rotulo: 'Títulos dublados', total: titulosDublados.value.length },
  )

  return creditos.filter(Boolean)
})

const creditosAba = computed(() => {
  const lista = creditosPessoa.value[abaPessoa.value] || []
  return config.mostrarConteudoAdulto || abaPessoa.value !== 'atuacao'
    ? lista
    : lista.filter((obra) => !obra.adulto)
})
const listaCreditos = useListaPesquisavel(creditosAba, {
  textoDe: (o) => [o.titulo, o.tituloOriginal, o.personagem, o.ano, o.genero, ...(o.funcoes || [])],
  filtro: (o) => filtro.value === 'todos' || o.tipo === filtro.value,
  porPagina: 12,
})
// Filtro Tudo/Filmes/Séries só aparece se a lista tiver os dois tipos (senão não serve para nada)
const temFilmesESeries = (lista) => lista.some((o) => o.tipo === 'filme') && lista.some((o) => o.tipo === 'serie')
const filtroCreditosUtil = computed(() => temFilmesESeries(creditosAba.value))
const filtroTitulosUtil = computed(() => temFilmesESeries(titulosDublados.value))
const rotuloCreditoAtual = computed(() => rotulosCreditosPessoa[abaPessoa.value] || 'Filmografia')
const ehAbaCredito = computed(() => Object.prototype.hasOwnProperty.call(rotulosCreditosPessoa, abaPessoa.value))

function abrirPessoa(pessoaId) {
  if (!pessoaId) return
  vozAberta.value = null
  router.push({ name: 'ator', params: { id: pessoaId } })
}

/* Modal com as obras em que um dublador fez a voz deste ator */
const vozAberta = ref(null)
function abrirObraDaVoz(obra) {
  vozAberta.value = null
  ui.abrirDetalhes(obra)
}
const resumoObras = (v, limite = 3) => {
  const obras = v.obras || []
  // "O Retorno do Rei (Versão Estendida)": a observação explica por que ele dublou ali
  const titulos = obras.slice(0, limite).map((o) => (o.observacao ? `${o.titulo} (${o.observacao})` : o.titulo)).join(', ')
  const restantes = Math.max(0, obras.length - limite)
  return restantes ? `${titulos} +${restantes}` : titulos
}
const pessoaBase = ref(null)   // dados do TMDB (ou base mínima de quem não tem TMDB)
const complemento = computed(() => pessoasStore.complementoDe(id.value))
const CAMPOS_COMPLEMENTO = ['foto', 'biografia', 'localNascimento', 'nascimento', 'falecimento']
// o TMDB prevalece e o complemento preenche o que falta — exceto nos campos
// marcados como "Meu" (sobrepor), onde o dado local ganha do TMDB
const pessoa = computed(() => {
  const base = pessoaBase.value
  if (!base) return null
  const extra = complemento.value || {}
  const sobrepor = extra.sobrepor || []
  const mesclada = { ...base }
  for (const campo of CAMPOS_COMPLEMENTO) {
    mesclada[campo] = (sobrepor.includes(campo) && extra[campo]) || base[campo] || extra[campo] || null
  }
  // situação escolhida por você (e diferente de falecido) esconde a data de falecimento do TMDB
  if (sobrepor.includes('situacao') && extra.situacao && extra.situacao !== 'falecido') mesclada.falecimento = null
  if (base.local) mesclada.nome = extra.nome || base.nome
  return mesclada
})
const erro = ref(false)
const filtro = ref('todos')
const biografiaAberta = ref(false)
const adultosRevelados = ref(new Set())

// id do TMDB (número) ou id local ("mw-nome") de quem não tem TMDB
const id = computed(() => {
  const bruto = String(route.params.id || '')
  return ehIdLocal(bruto) ? bruto : Number(bruto)
})
const semTmdb = computed(() => ehIdLocal(id.value))
const podeExpandirBiografia = computed(() => (pessoa.value?.biografia?.length ?? 0) > 320)

function formatarData(data) {
  if (!data) return ''
  const [ano, mes, dia] = data.split('-').map(Number)
  if (!ano || !mes || !dia) return data
  return new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/busca')
}

async function compartilhar() {
  if (!pessoa.value) return
  const url = window.location.href
  try {
    if (navigator.share) {
      await navigator.share({ title: pessoa.value.nome, text: `Veja ${pessoa.value.nome} no Must Watch`, url })
      return
    }
    await navigator.clipboard.writeText(url)
  } catch {
    /* cancelamento do compartilhamento não é erro da tela */
  }
}

function revelarAdulto(chave) {
  const novos = new Set(adultosRevelados.value)
  novos.add(String(chave))
  adultosRevelados.value = novos
}

function ocultarAdulto(chave) {
  const novos = new Set(adultosRevelados.value)
  novos.delete(String(chave))
  adultosRevelados.value = novos
}

function adultoRevelado(chave) {
  return adultosRevelados.value.has(String(chave))
}

function abrirBiografia() {
  if (pessoa.value?.biografia) biografiaAberta.value = true
}

watch(filtro, () => {
  listaCreditos.voltarAoInicio()
})
watch(abaPessoa, () => {
  filtro.value = 'todos'
  listaCreditos.voltarAoInicio()
})

watch(
  id,
  async (valor) => {
    pessoaBase.value = null
    erro.value = false
    filtro.value = 'todos'
    biografiaAberta.value = false
    if (!valor) {
      router.replace('/busca')
      return
    }
    dublagens.value = []
    perfilDublador.value = null
    dubladoresDoAtor.value = []
    listaVozes.limpar()
    listaDublados.limpar()
    listaTitulos.limpar()
    tipoTitulos.value = 'todos'
    tituloAberto.value = null
    pessoasStore.carregar(valor)
    const dadosDublador = dublagensStore.carregarDadosDublador(valor).then((resultado) => {
      if (id.value !== valor) return resultado
      dublagens.value = resultado.obras || []
      perfilDublador.value = resultado.perfil || null
      return resultado
    })
    dublagensStore.dubladoresDoAtor(valor).then((lista) => {
      if (id.value === valor) dubladoresDoAtor.value = lista
    })
    try {
      if (ehIdLocal(valor)) {
        // pessoa sem TMDB: nome vem do complemento ou do índice de dublagens
        const [resultado, extra] = await Promise.all([dadosDublador, pessoasStore.carregar(valor)])
        if (id.value !== valor) return
        const nome = extra?.nome || resultado?.perfil?.nome
        if (!nome && !resultado?.obras?.length) throw new Error('Pessoa não encontrada')
        pessoaBase.value = { id: valor, local: true, nome: nome || 'Dublador', foto: null, biografia: '', obras: [] }
      } else {
        pessoaBase.value = await detalhesAtor(valor)
      }
      seoPessoa(pessoa.value, props.papel)
    } catch {
      erro.value = true
    }
  },
  { immediate: true },
)

/* Sincronizar com o TMDB (admin): ver useSincronizarPessoa; aqui só recarrega as abas */
const { sincronizando: sincronizandoId, sincronizar } = useSincronizarPessoa()
const sincronizando = computed(() => Boolean(sincronizandoId.value))
async function sincronizarComTmdb() {
  const pessoaId = id.value
  if (!ehAdmin.value || !pessoaId) return
  const titulos = [...dublagens.value.map((d) => d.chave), ...dubladoresDoAtor.value.map((o) => o.chave)]
  const resultado = await sincronizar(pessoaId, { titulos })
  if (!resultado || id.value !== pessoaId) return
  pessoaBase.value = resultado.pessoa
  if (!resultado.ok) return
  // recarrega as abas de dublagem com os dados novos
  const [dadosDublador, dubladores] = await Promise.all([
    dublagensStore.carregarDadosDublador(pessoaId),
    dublagensStore.dubladoresDoAtor(pessoaId),
  ])
  if (id.value !== pessoaId) return
  dublagens.value = dadosDublador.obras || []
  perfilDublador.value = dadosDublador.perfil || null
  dubladoresDoAtor.value = dubladores
}

/* Completar dados (admin): complemento local, o TMDB prevalece quando tiver */
const completando = ref(false)
async function salvarComplemento({ complemento: dados, perfil }) {
  const ok = await pessoasStore.salvar(id.value, dados)
  // perfil de dublador (falecido / link de apoio) vai junto, no mesmo formulário
  const okPerfil = perfil ? await salvarPerfil(perfil) : true
  completando.value = false
  ui.avisar(ok && okPerfil ? 'Dados salvos ✓' : 'Não foi possível salvar tudo')
}

/* Transferir dublagens desta pessoa para outra (admin; corrige homônimo da importação) */
const transferindo = ref(false)
async function transferirDublagens({ destino, chaves }) {
  const origemId = id.value
  const r = await dublagensStore.transferirDublagens(origemId, destino, chaves)
  transferindo.value = false
  if (!r.ok) {
    ui.avisar('Não foi possível transferir as dublagens')
    return
  }
  const dados = await dublagensStore.carregarDadosDublador(origemId)
  if (id.value === origemId) {
    dublagens.value = dados.obras || []
    perfilDublador.value = dados.perfil || null
    if (!dublagens.value.length) abaPessoa.value = 'atuacao'
  }
  ui.avisar(`${r.transferidas} ${r.transferidas === 1 ? 'dublagem transferida' : 'dublagens transferidas'} para ${destino.nome} ✓`)
}

async function salvarPerfil(perfil = null) {
  if (!ehAdmin.value || !pessoa.value || salvandoPerfilDublador.value) return false
  if (perfil) perfilDublador.value = { ...(perfilDublador.value || {}), ...perfil }
  salvandoPerfilDublador.value = true
  try {
    return await dublagensStore.salvarPerfilDublador(pessoa.value.id, perfilDublador.value || {})
  } finally {
    salvandoPerfilDublador.value = false
  }
}

/* ── episódios da pessoa numa série (modal separado por temporada) ── */
const modalEpisodios = ref(null) // { serieId, titulo, temporadas, personagem }
const abrindoEpisodios = ref(null) // chave da série enquanto busca as temporadas
async function abrirEpisodios(obra) {
  if (!obra?.id || abrindoEpisodios.value) return
  abrindoEpisodios.value = obra.chave
  try {
    const serie = await resumoSerie(obra.id)
    modalEpisodios.value = {
      serieId: Number(obra.id),
      titulo: obra.titulo,
      temporadas: serie?.seasons || [],
      personagem: obra.personagem || null,
    }
  } catch {
    ui.avisar('Não deu para carregar as temporadas desta série')
  } finally {
    abrindoEpisodios.value = null
  }
}
</script>

<template>
  <div class="detalhes-page ator-page">
    <BarraFlutuante
      :titulo="pessoa?.nome"
      :titulo-fallback="ROTULO_PAPEL"
      :compartilhar-desabilitado="!pessoa"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro" class="estado detalhe-erro">
      <h2>Não foi possível carregar o {{ ROTULO_PAPEL.toLowerCase() }}</h2>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn secondary radius-md medium" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="pessoa">
      <section
        class="hero hero-topo"
        :style="pessoa.foto ? { '--backdrop': `url(${imagem(pessoa.foto, 'g')})` } : undefined"
      >
        <div class="hero-backdrop" aria-hidden="true"></div>
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <img v-if="pessoa.foto" class="poster" :class="{ 'is-falecido': situacao === 'falecido' }" :src="imagem(pessoa.foto, 'g')" :alt="`Foto de ${pessoa.nome}`" />
            <div v-else class="poster vazio">sem foto</div>
            <p v-if="creditoFoto" class="credito-foto">
              Foto: <a :href="creditoFoto.url" target="_blank" rel="noopener">{{ creditoFoto.nome }}</a>
            </p>
            <button class="pedir-remocao" type="button" @click="pedindoRemocao = true">Solicitar remoção ou correção</button>
          </div>

          <div class="hero-info">
            <div class="etiquetas">
              <span class="tipo-label">{{ semTmdb ? 'Dublador' : ehDublador ? `${ROTULO_PAPEL} · Dublador` : ROTULO_PAPEL }}</span>
              <span class="situacao-label" :class="situacao">{{ ROTULO_SITUACAO[situacao] }}</span>
              <span v-if="complemento?.starTalent" class="star-label" title="Celebridade convidada para dublar, não é dublador de carreira">★ Star talent</span>
              <span v-if="ehAdmin && desativada" class="desativada-label" title="Não aparece nas buscas de dublador">Desativado</span>
            </div>
            <h1>
              {{ pessoa.nome }}
              <small v-if="ehAdmin" class="id-admin" :title="semTmdb ? 'Sem página no TMDB (id do app)' : 'Id da pessoa no TMDB'">
                {{ semTmdb ? 'sem TMDB' : `#${pessoa.id}` }}
              </small>
              <BotaoMaisAcoes
                v-if="ehAdmin"
                compacto
                :ocupado="ocupadoAdmin"
                :rotulo="`Ações de admin para ${pessoa.nome}`"
                @click="menuAdmin = true"
              />
            </h1>

            <p v-if="pessoa.biografia" class="biografia-hero">{{ pessoa.biografia }}</p>
            <p v-else class="biografia-hero indisponivel">Biografia não disponível.</p>

            <button
              v-if="pessoa.biografia && podeExpandirBiografia"
              class="biografia-ler-mais"
              type="button"
              @click="abrirBiografia"
            >
              Ler mais
            </button>

            <div class="hero-meta">
              <span v-if="pessoa.nascimento">Nascimento: {{ formatarData(pessoa.nascimento) }}</span>
              <span v-if="pessoa.falecimento">Falecimento: {{ formatarData(pessoa.falecimento) }}</span>
              <span v-if="pessoa.localNascimento">{{ pessoa.localNascimento }}</span>
            </div>

            <div class="acoes-pessoa">
              <a
                v-if="pessoa.imdb"
                class="btn primary radius-md acao-imdb"
                :href="`https://www.imdb.com/name/${pessoa.imdb}/`"
                target="_blank"
                rel="noopener"
              >
                Ver no IMDb
              </a>
              <a
                v-if="podeApoiarDublador"
                class="btn secondary radius-md medium acao-apoiar-dublador"
                :href="perfilDublador.urlApoio"
                target="_blank"
                rel="noopener noreferrer"
              >
                Apoiar dublador
              </a>
            </div>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <nav v-if="abasPessoa.length > 1" class="abas-pessoa" role="tablist" aria-label="Seções da pessoa">
          <button
            v-for="a in abasPessoa"
            :key="a.id"
            class="aba-pessoa"
            :class="{ ativa: abaPessoa === a.id }"
            type="button"
            role="tab"
            :aria-selected="abaPessoa === a.id"
            @click="abaPessoa = a.id"
          >{{ a.rotulo }} <span>{{ a.total }}</span></button>
        </nav>

        <!-- Dubladores: quem já deu voz a esta pessoa (destaque no dublador, obras embaixo) -->
        <section v-if="abaPessoa === 'dubladores'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Dubladores" :total="listaVozes.filtrados.value.length" singular="dublador" plural="dubladores" />

          <BuscaLista v-model="listaVozes.busca.value" placeholder="Buscar por dublador, título ou personagem" rotulo="Buscar nos dubladores" />

          <div v-if="listaVozes.visiveis.value.length" class="lista-vozes">
            <CartaoVoz
              v-for="v in listaVozes.visiveis.value"
              :key="v.chave"
              :title="`Ver as dublagens de ${v.nome}`"
              @click="vozAberta = v"
              :nome="v.nome"
              :detalhe="`${v.obras.length} ${v.obras.length === 1 ? 'título' : 'títulos'}`"
              :resumo="resumoObras(v)"
              :foto="v.foto"
            />
          </div>
          <p v-else class="vazio">Nenhum dublador encontrado para essa busca.</p>

          <BotaoCarregarMais v-if="listaVozes.restantes.value > 0" :restantes="listaVozes.restantes.value" @carregar="listaVozes.carregarMais()" />
        </section>

        <!-- Atores dublados: quem esta pessoa já dublou (destaque no ator, obras no modal) -->
        <section v-if="abaPessoa === 'dublados'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Atores dublados" :total="listaDublados.filtrados.value.length" singular="ator" plural="atores">
            <button
              v-if="ehAdmin"
              class="transferir-dublagens"
              type="button"
              title="Passar estas dublagens para outra pessoa (ex.: homônimo errado)"
              @click="transferindo = true"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>
              Transferir
            </button>
          </CabecalhoPainel>

          <BuscaLista v-model="listaDublados.busca.value" placeholder="Buscar por ator, título ou personagem" rotulo="Buscar nos atores dublados" />

          <div v-if="listaDublados.visiveis.value.length" class="lista-vozes">
            <CartaoVoz
              v-for="v in listaDublados.visiveis.value"
              :key="v.chave"
              :title="`Ver as dublagens de ${v.nome}`"
              @click="vozAberta = v"
              :nome="v.nome"
              :detalhe="`${v.obras.length} ${v.obras.length === 1 ? 'título' : 'títulos'}`"
              :resumo="resumoObras(v, 3)"
              :foto="v.foto"
            />
          </div>
          <p v-else class="vazio">Nenhum ator encontrado para essa busca.</p>

          <BotaoCarregarMais v-if="listaDublados.restantes.value > 0" :restantes="listaDublados.restantes.value" @carregar="listaDublados.carregarMais()" />
        </section>

        <!-- Títulos dublados: obras em que esta pessoa dublou (atores no modal) -->
        <section v-if="abaPessoa === 'titulos'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Títulos dublados" :total="listaTitulos.filtrados.value.length" singular="título" plural="títulos">
            <FiltroTipo v-if="filtroTitulosUtil" v-model="tipoTitulos" />
          </CabecalhoPainel>

          <BuscaLista v-model="listaTitulos.busca.value" placeholder="Buscar por título, ator ou personagem" rotulo="Buscar nos títulos dublados" />

          <div v-if="listaTitulos.visiveis.value.length" class="lista-vozes">
            <CartaoVoz
              v-for="t in listaTitulos.visiveis.value"
              :key="t.chave"
              :title="`Ver quem ${pessoa?.nome} dublou em ${t.titulo}`"
              @click="tituloAberto = t"
              :nome="t.titulo"
              :detalhe="[t.ano, t.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ')"
              :resumo="resumoAtores(t)"
              formato="poster"
              :poster="t.poster"
            />
          </div>
          <p v-else class="vazio">Nenhum título encontrado{{ listaTitulos.busca.value ? ' para essa busca' : '' }}.</p>

          <BotaoCarregarMais v-if="listaTitulos.restantes.value > 0" :restantes="listaTitulos.restantes.value" @carregar="listaTitulos.carregarMais()" />
        </section>

        <CreditoDublagem v-if="['dubladores', 'dublados', 'titulos'].includes(abaPessoa)" />

        <section v-if="ehAbaCredito" class="painel filmografia-painel">
          <CabecalhoPainel :rotulo="rotuloCreditoAtual" :total="listaCreditos.filtrados.value.length" singular="título" plural="títulos">

            <FiltroTipo v-if="filtroCreditosUtil" v-model="filtro" />
          </CabecalhoPainel>

          <BuscaLista
            v-model="listaCreditos.busca.value"
            :placeholder="abaPessoa === 'eleMesmo' ? 'Buscar por título ou ano' : 'Buscar por título, função, personagem ou ano'"
            :rotulo="`Buscar em ${rotuloCreditoAtual.toLowerCase()}`"
          />

          <div v-if="!config.mostrarConteudoAdulto && abaPessoa === 'atuacao' && pessoa.obras?.some((obra) => obra.adulto)" class="aviso-conteudo-adulto">
            <span>Conteúdo adulto ocultado</span>
            <button type="button" class="link-conteudo-adulto" @click="config.mostrarConteudoAdulto = true">Permitir em Ajustes</button>
          </div>

          <div v-if="listaCreditos.visiveis.value.length" class="lista-filmografia">
            <article
              v-for="obra in listaCreditos.visiveis.value"
              :key="obra.chave"
              class="item-filmografia"
              role="button"
              tabindex="0"
              @click="ui.abrirDetalhes(obra)"
              @keydown.enter.prevent="ui.abrirDetalhes(obra)"
              @keydown.space.prevent="ui.abrirDetalhes(obra)"
            >
              <div
                class="item-poster-wrap"
                :class="{ 'item-poster-adulto-wrap': obra.adulto }"
                @mouseleave="obra.adulto && ocultarAdulto(obra.chave)"
              >
                <img
                  v-if="obra.poster"
                  class="item-poster"
                  :class="{ 'poster-adulto': obra.adulto && !adultoRevelado(obra.chave) }"
                  :src="imagem(obra.poster, 'm')"
                  :alt="`Pôster de ${obra.titulo}`"
                  loading="lazy"
                />
                <div v-else class="item-poster vazio">sem pôster</div>
                <button
                  v-if="obra.adulto && !adultoRevelado(obra.chave)"
                  class="adulto-revelar"
                  type="button"
                  aria-label="Mostrar conteúdo explícito"
                  title="Mostrar conteúdo explícito"
                  @click.stop="revelarAdulto(obra.chave)"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>
                </button>
              </div>

              <div class="item-info">
                <div class="item-titulo-linha">
                  <h3>{{ obra.titulo }}</h3>
                  <button
                    v-if="obra.tipo === 'serie' && obra.episodios > 0"
                    class="item-episodios item-episodios-botao"
                    type="button"
                    :title="`Ver os episódios de ${obra.titulo}`"
                    @click.stop="abrirEpisodios(obra)"
                    @keydown.enter.stop
                    @keydown.space.stop
                  >
                    {{ obra.episodios }} {{ obra.episodios === 1 ? 'episódio' : 'episódios' }}
                  </button>
                </div>
                <div class="item-sub">
                  <span v-if="obra.ano">{{ obra.ano }}</span>
                  <span>{{ obra.tipo === 'serie' ? 'Série' : 'Filme' }}</span>
                  <span v-if="obra.nota && obra.votos >= 20" class="item-nota">★ {{ obra.nota.toFixed(1) }}</span>
                </div>
                <p v-if="abaPessoa === 'atuacao' && obra.personagem" class="item-genero">{{ obra.personagem }}</p>
                <p v-else-if="obra.funcoes?.length" class="item-genero">{{ obra.funcoes.join(' · ') }}</p>
                <p v-if="obra.sinopse" class="item-sinopse">{{ obra.sinopse }}</p>
              </div>

              <div class="item-seta" aria-hidden="true">›</div>
            </article>
          </div>
          <p v-else class="vazio">Nenhum título encontrado{{ listaCreditos.busca.value ? ' para essa busca' : ' para este filtro' }}.</p>

          <BotaoCarregarMais v-if="listaCreditos.restantes.value > 0" :restantes="listaCreditos.restantes.value" @carregar="listaCreditos.carregarMais()" />
        </section>
      </main>
      <ModalAcoes
        :aberto="menuAdmin"
        :titulo="pessoa.nome"
        :subtitulo="semTmdb ? 'Pessoa do app (sem TMDB)' : `TMDB #${pessoa.id}`"
        :opcoes="opcoesAdmin"
        @escolher="escolherAdmin"
        @fechar="menuAdmin = false"
      />
      <ModalBiografia :aberto="biografiaAberta" :titulo="pessoa.nome" :texto="pessoa.biografia" @fechar="biografiaAberta = false" />
    </template>

    <div v-else class="carregando">
      <div class="esqueleto linha destaque"></div>
      <div class="esqueleto linha"></div>
      <div class="esqueleto linha curta"></div>
      <div class="esqueleto linha"></div>
    </div>
    <ModalSolicitarRemocao
      :aberto="pedindoRemocao"
      :pessoa="pessoa ? { id, nome: pessoa.nome } : null"
      @enviado="aoEnviarRemocao"
      @fechar="pedindoRemocao = false"
    />

    <ModalComplementoPessoa
      :aberto="completando"
      :pessoa-tmdb="pessoaBase"
      :complemento="complemento"
      :sem-tmdb="semTmdb"
      :nome-atual="pessoa?.nome || ''"
      :eh-dublador="ehDublador"
      :perfil="perfilDublador"
      :texto-gerado="biografiaGerada"
      :pessoa-id="id"
      @salvar="salvarComplemento"
      @fechar="completando = false"
    />

    <ModalTransferirDublagens
      :aberto="transferindo"
      :origem="pessoa ? { id: semTmdb ? null : pessoa.id, local: semTmdb ? id.value : null, nome: pessoa.nome, foto: pessoa.foto } : null"
      :obras="dublagens"
      @confirmar="transferirDublagens"
      @fechar="transferindo = false"
    />

    <ModalBase :aberto="Boolean(vozAberta)" :camada="250" rotulo="Dublagens" @fechar="vozAberta = null">
      <template v-if="vozAberta">
        <div class="voz-modal-topo">
          <FotoPessoa :foto="vozAberta.foto" :alt="vozAberta.nome" :tamanho="64" />
          <div>
            <h2 class="voz-modal-nome">{{ vozAberta.nome }}</h2>
            <p class="voz-modal-sub">
              {{ vozAberta.legenda === 'Voz de' ? `Voz de ${pessoa?.nome}` : `Dublado por ${pessoa?.nome}` }} em
              {{ vozAberta.obras.length }} {{ vozAberta.obras.length === 1 ? 'título' : 'títulos' }}
            </p>
          </div>
        </div>

        <div class="voz-modal-lista">
          <button
            v-for="o in vozAberta.obras"
            :key="o.chave"
            class="voz-modal-item"
            type="button"
            @click="abrirObraDaVoz(o)"
          >
            <img v-if="o.poster" :src="imagem(o.poster, 'm')" :alt="`Pôster de ${o.titulo}`" loading="lazy" />
            <div v-else class="voz-modal-sem-poster" aria-hidden="true"></div>
            <div class="voz-modal-info">
              <strong>{{ o.titulo }}</strong>
              <span>{{ [o.ano, o.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</span>
              <span v-if="o.personagem">como {{ o.personagem }}</span>
              <span v-if="o.estudio || o.temporadas?.length" class="voz-modal-extra">
                {{ [rotuloTemporadas(o.temporadas), o.estudio].filter(Boolean).join(' · ') }}
              </span>
              <span v-if="o.observacao" class="voz-modal-obs">{{ o.observacao }}</span>
            </div>
            <svg class="voz-modal-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>

        <button
          v-if="vozAberta.id"
          class="btn medium radius-md primary voz-modal-perfil full-width"
          type="button"
          @click="abrirPessoa(vozAberta.id)"
        >Ver página de {{ vozAberta.nome }}</button>
      </template>
    </ModalBase>


    <ModalBase :aberto="Boolean(tituloAberto)" :camada="250" rotulo="Atores dublados" @fechar="tituloAberto = null">
      <template v-if="tituloAberto">
        <div class="voz-modal-topo">
          <img v-if="tituloAberto.poster" class="titulo-modal-poster" :src="imagem(tituloAberto.poster, 'm')" :alt="`Pôster de ${tituloAberto.titulo}`" />
          <div v-else class="titulo-modal-poster card-titulo-sem-poster" aria-hidden="true"></div>
          <div>
            <h2 class="voz-modal-nome">{{ tituloAberto.titulo }}</h2>
            <p class="voz-modal-sub">
              {{ [tituloAberto.ano, tituloAberto.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }} ·
              {{ pessoa?.nome }} dublou {{ tituloAberto.atores.length }} {{ tituloAberto.atores.length === 1 ? 'ator' : 'atores' }}
            </p>
          </div>
        </div>

        <div class="voz-modal-lista">
          <button
            v-for="a in tituloAberto.atores"
            :key="`${a.id}-${a.personagem}`"
            class="voz-modal-item"
            type="button"
            :disabled="!a.id"
            @click="abrirAtorDoTitulo(a)"
          >
            <FotoPessoa :foto="fotoAtor(a)" :alt="a.nome" :tamanho="46" />
            <div class="voz-modal-info">
              <strong>{{ a.nome }}</strong>
              <span v-if="a.personagem">como {{ a.personagem }}</span>
              <span v-if="a.estudio || a.temporadas?.length" class="voz-modal-extra">
                {{ [rotuloTemporadas(a.temporadas), a.estudio].filter(Boolean).join(' · ') }}
              </span>
              <span v-if="a.observacao" class="voz-modal-obs">{{ a.observacao }}</span>
            </div>
            <svg v-if="a.id" class="voz-modal-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>

        <button class="btn medium radius-md primary voz-modal-perfil full-width" type="button" @click="abrirObraDoTitulo(tituloAberto)">
          Ver {{ tituloAberto.tipo === 'serie' ? 'a série' : 'o filme' }}
        </button>
      </template>
    </ModalBase>

    <ModalEpisodiosPessoa
      :aberto="Boolean(modalEpisodios)"
      :serie-id="modalEpisodios?.serieId ?? null"
      :temporadas="modalEpisodios?.temporadas ?? []"
      :titulo-serie="modalEpisodios?.titulo ?? ''"
      :pessoa="modalEpisodios && pessoa ? { id: pessoa.id, nome: pessoa.nome, personagem: modalEpisodios.personagem } : null"
      @fechar="modalEpisodios = null"
    />
  </div>

</template>

<style scoped lang="scss">
@use '@/assets/paginas/pessoa';
.credito-foto {
  margin: 6px 0 0; color: var(--muted); font-family: var(--ui); font-size: 10.5px; text-align: center;
}
.credito-foto a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.credito-foto a:hover { color: var(--gold); }
.pedir-remocao {
  display: block; margin: 4px auto 0; padding: 2px 4px; border: none; background: none; cursor: pointer;
  color: var(--muted); font-family: var(--ui); font-size: 10.5px; text-decoration: underline; text-underline-offset: 2px; opacity: 0.75;
}
.pedir-remocao:hover { color: var(--gold); opacity: 1; }
</style>
