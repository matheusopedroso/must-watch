<script setup>
import { seoPessoa } from '@/utils/seo'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { detalhesAtor, esquecerObrasTMDB, esquecerPessoaTMDB, imagem, resumoSerie } from '@/services/tmdb'
import ModalEpisodiosPessoa from '@/components/ModalEpisodiosPessoa.vue'
import ModalBase from '@/components/ModalBase.vue'
import ModalTransferirDublagens from '@/components/ModalTransferirDublagens.vue'
import ModalComplementoPessoa from '@/components/ModalComplementoPessoa.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { ehIdLocal, idDaPessoa } from '@/utils/pessoaLocal'
import { rotuloTemporadas } from '@/utils/temporadas'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const config = useConfigStore()
const conta = useContaStore()
const dublagensStore = useDublagensStore()
const pessoasStore = usePessoasStore()
const dublagens = ref([])          // obras em que esta pessoa DUBLOU alguém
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
// Padrão: atuação; para pessoa só do app (sem TMDB), atores dublados.
const ABAS_PESSOA = ['atuacao', 'direcao', 'producao', 'roteiro', 'eleMesmo', 'outros', 'dubladores', 'dublados', 'titulos']
const abaPessoa = useAbaNaUrl({ validas: ABAS_PESSOA, padrao: () => (ehIdLocal(route.params.id) ? 'dublados' : 'atuacao') })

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
const rotulosCreditosPessoa = {
  atuacao: 'Atuação',
  direcao: 'Direção',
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
  if (!pessoa.value?.biografia) return
  biografiaAberta.value = true
  document.body.style.overflow = 'hidden'
}

function fecharBiografia() {
  biografiaAberta.value = false
  document.body.style.overflow = ''
}

function tratarTeclaBiografia(event) {
  if (event.key === 'Escape') fecharBiografia()
}

window.addEventListener('keydown', tratarTeclaBiografia)
onUnmounted(() => {
  window.removeEventListener('keydown', tratarTeclaBiografia)
  document.body.style.overflow = ''
})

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
    fecharBiografia()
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
      seoPessoa(pessoa.value)
    } catch {
      erro.value = true
    }
  },
  { immediate: true },
)

/*
 * Sincronizar com o TMDB (admin): busca a pessoa de novo, sem cache, e atualiza
 * o nome/foto copiados nos registros de dublagem. Útil depois de corrigir a pessoa no TMDB.
 */
const sincronizando = ref(false)
async function sincronizarComTmdb() {
  const pessoaId = id.value
  if (!ehAdmin.value || !pessoaId || sincronizando.value) return
  sincronizando.value = true
  try {
    esquecerPessoaTMDB(pessoaId)
    const atualizada = await detalhesAtor(pessoaId)
    if (id.value !== pessoaId) return
    pessoaBase.value = atualizada
    // títulos onde a pessoa aparece (como atriz/ator ou dublando): o elenco guardado
    // desses títulos é descartado, para o cartão mostrar a foto e o nome novos
    const titulos = [
      ...(atualizada.obras || []).map((m) => m.chave),
      ...dublagens.value.map((d) => d.chave),
      ...dubladoresDoAtor.value.map((o) => o.chave),
    ].filter(Boolean)
    esquecerObrasTMDB(titulos)
    ui.esquecer(titulos)
    const { ok, total } = await dublagensStore.sincronizarPessoa(pessoaId, { nome: atualizada.nome, foto: atualizada.foto })
    if (!ok) {
      ui.avisar('Dados do TMDB atualizados, mas não foi possível atualizar as dublagens')
      return
    }
    // recarrega as abas de dublagem com os dados novos
    const [dadosDublador, dubladores] = await Promise.all([
      dublagensStore.carregarDadosDublador(pessoaId),
      dublagensStore.dubladoresDoAtor(pessoaId),
    ])
    if (id.value !== pessoaId) return
    dublagens.value = dadosDublador.obras || []
    perfilDublador.value = dadosDublador.perfil || null
    dubladoresDoAtor.value = dubladores
    ui.avisar(total ? `Sincronizado com o TMDB ✓ (${total} ${total === 1 ? 'registro atualizado' : 'registros atualizados'})` : 'Sincronizado com o TMDB ✓')
  } catch {
    ui.avisar('Não foi possível buscar os dados no TMDB agora')
  } finally {
    sincronizando.value = false
  }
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
      titulo-fallback="Ator"
      :compartilhar-desabilitado="!pessoa"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro" class="estado detalhe-erro">
      <h2>Não foi possível carregar o ator</h2>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn secondary radius-md medium" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="pessoa">
      <section
        class="hero"
        :style="pessoa.foto ? { '--backdrop': `url(${imagem(pessoa.foto, 'g')})` } : undefined"
      >
        <div class="hero-backdrop" aria-hidden="true"></div>
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <img v-if="pessoa.foto" class="poster" :class="{ 'is-falecido': situacao === 'falecido' }" :src="imagem(pessoa.foto, 'g')" :alt="`Foto de ${pessoa.nome}`" />
            <div v-else class="poster vazio">sem foto</div>
          </div>

          <div class="hero-info">
            <div class="etiquetas">
              <span class="tipo-label">{{ semTmdb ? 'Dublador' : ehDublador ? 'Ator · Dublador' : 'Ator' }}</span>
              <span class="situacao-label" :class="situacao">{{ ROTULO_SITUACAO[situacao] }}</span>
              <span v-if="complemento?.starTalent" class="star-label" title="Celebridade convidada para dublar, não é dublador de carreira">★ Star talent</span>
              <span v-if="ehAdmin && desativada" class="desativada-label" title="Não aparece nas buscas de dublador">Desativado</span>
            </div>
            <h1>
              {{ pessoa.nome }}
              <small v-if="ehAdmin" class="id-admin" :title="semTmdb ? 'Sem página no TMDB (id do app)' : 'Id da pessoa no TMDB'">
                {{ semTmdb ? 'sem TMDB' : `#${pessoa.id}` }}
              </small>
              <button
                v-if="ehAdmin"
                class="sincronizar-discreto"
                type="button"
                title="Editar (foto, biografia, datas e perfil de dublador)"
                aria-label="Editar"
                @click="completando = true"
              >
                <svg class="icone-sincronizar" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />
                </svg>
              </button>
              <button
                v-if="ehAdmin"
                class="sincronizar-discreto"
                :class="{ ativo: desativada }"
                type="button"
                :disabled="alternandoDesativada"
                :title="desativada ? 'Reativar: volta a aparecer nas buscas de dublador' : 'Desativar: some das buscas de dublador (homônimo, duplicado)'"
                :aria-label="desativada ? 'Reativar nas buscas' : 'Desativar nas buscas'"
                @click="alternarDesativada"
              >
                <svg class="icone-sincronizar" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" />
                </svg>
              </button>
              <button
                v-if="ehAdmin && dublagens.length"
                class="sincronizar-discreto excluir-discreto"
                type="button"
                :disabled="excluindoDublador"
                title="Excluir das dublagens (dublador que não existe, criado por engano)"
                aria-label="Excluir das dublagens"
                @click="excluirDublador"
              >
                <svg class="icone-sincronizar" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
              <button
                v-if="ehAdmin && !semTmdb"
                class="sincronizar-discreto"
                type="button"
                :disabled="sincronizando"
                :title="sincronizando ? 'Sincronizando com o TMDB…' : 'Sincronizar com o TMDB (nome e foto nas dublagens)'"
                :aria-label="sincronizando ? 'Sincronizando com o TMDB' : 'Sincronizar com o TMDB'"
                @click="sincronizarComTmdb"
              >
                <svg class="icone-sincronizar" :class="{ girando: sincronizando }" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 21v-5h5" />
                </svg>
              </button>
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
          <div class="filmografia-cabecalho">
            <div>
              <div class="section-kicker">Dubladores</div>
              <h2>{{ listaVozes.filtrados.value.length }} {{ listaVozes.filtrados.value.length === 1 ? 'dublador' : 'dubladores' }}</h2>
            </div>
          </div>

          <BuscaLista v-model="listaVozes.busca.value" placeholder="Buscar por dublador, título ou personagem" rotulo="Buscar nos dubladores" />

          <div v-if="listaVozes.visiveis.value.length" class="lista-vozes">
            <button
              v-for="v in listaVozes.visiveis.value"
              :key="v.chave"
              class="card-voz"
              type="button"
              :title="`Ver as dublagens de ${v.nome}`"
              @click="vozAberta = v"
            >
              <img v-if="v.foto" :src="imagem(v.foto, 'm')" :alt="v.nome" loading="lazy" />
              <div v-else class="card-voz-sem-foto" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              </div>
              <div class="card-voz-info">
                <div class="card-voz-topo">
                  <span class="card-voz-nome">{{ v.nome }}</span>
                  <span class="card-voz-qtd">{{ v.obras.length }} {{ v.obras.length === 1 ? 'título' : 'títulos' }}</span>
                </div>
                <span class="card-voz-resumo">{{ resumoObras(v) }}</span>
              </div>
              <svg class="card-voz-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
          <p v-else class="vazio">Nenhum dublador encontrado para essa busca.</p>

          <div v-if="listaVozes.restantes.value > 0" class="carregar-mais-wrap">
            <button class="btn carregar-mais primary-line" type="button" @click="listaVozes.carregarMais()">
              Carregar mais ({{ listaVozes.restantes.value }})
            </button>
          </div>
        </section>

        <!-- Atores dublados: quem esta pessoa já dublou (destaque no ator, obras no modal) -->
        <section v-if="abaPessoa === 'dublados'" class="painel filmografia-painel">
          <div class="filmografia-cabecalho">
            <div>
              <div class="section-kicker">Atores dublados</div>
              <h2>{{ listaDublados.filtrados.value.length }} {{ listaDublados.filtrados.value.length === 1 ? 'ator' : 'atores' }}</h2>
            </div>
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
          </div>

          <BuscaLista v-model="listaDublados.busca.value" placeholder="Buscar por ator, título ou personagem" rotulo="Buscar nos atores dublados" />

          <div v-if="listaDublados.visiveis.value.length" class="lista-vozes">
            <button
              v-for="v in listaDublados.visiveis.value"
              :key="v.chave"
              class="card-voz"
              type="button"
              :title="`Ver as dublagens de ${v.nome}`"
              @click="vozAberta = v"
            >
              <img v-if="v.foto" :src="imagem(v.foto, 'm')" :alt="v.nome" loading="lazy" />
              <div v-else class="card-voz-sem-foto" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              </div>
              <div class="card-voz-info">
                <div class="card-voz-topo">
                  <span class="card-voz-nome">{{ v.nome }}</span>
                  <span class="card-voz-qtd">{{ v.obras.length }} {{ v.obras.length === 1 ? 'título' : 'títulos' }}</span>
                </div>
                <span class="card-voz-resumo">{{ resumoObras(v, 3) }}</span>
              </div>
              <svg class="card-voz-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
          <p v-else class="vazio">Nenhum ator encontrado para essa busca.</p>

          <div v-if="listaDublados.restantes.value > 0" class="carregar-mais-wrap">
            <button class="btn carregar-mais primary-line" type="button" @click="listaDublados.carregarMais()">
              Carregar mais ({{ listaDublados.restantes.value }})
            </button>
          </div>
        </section>

        <!-- Títulos dublados: obras em que esta pessoa dublou (atores no modal) -->
        <section v-if="abaPessoa === 'titulos'" class="painel filmografia-painel">
          <div class="filmografia-cabecalho">
            <div>
              <div class="section-kicker">Títulos dublados</div>
              <h2>{{ listaTitulos.filtrados.value.length }} {{ listaTitulos.filtrados.value.length === 1 ? 'título' : 'títulos' }}</h2>
            </div>
            <div v-if="filtroTitulosUtil" class="filtros">
              <button class="chip" :class="{ ativo: tipoTitulos === 'todos' }" type="button" @click="tipoTitulos = 'todos'">Tudo</button>
              <button class="chip" :class="{ ativo: tipoTitulos === 'filme' }" type="button" @click="tipoTitulos = 'filme'">Filmes</button>
              <button class="chip" :class="{ ativo: tipoTitulos === 'serie' }" type="button" @click="tipoTitulos = 'serie'">Séries</button>
            </div>
          </div>

          <BuscaLista v-model="listaTitulos.busca.value" placeholder="Buscar por título, ator ou personagem" rotulo="Buscar nos títulos dublados" />

          <div v-if="listaTitulos.visiveis.value.length" class="lista-vozes">
            <button
              v-for="t in listaTitulos.visiveis.value"
              :key="t.chave"
              class="card-voz card-titulo"
              type="button"
              :title="`Ver quem ${pessoa?.nome} dublou em ${t.titulo}`"
              @click="tituloAberto = t"
            >
              <img v-if="t.poster" class="card-titulo-poster" :src="imagem(t.poster, 'm')" :alt="`Pôster de ${t.titulo}`" loading="lazy" />
              <div v-else class="card-titulo-poster card-titulo-sem-poster" aria-hidden="true"></div>
              <div class="card-voz-info">
                <div class="card-voz-topo">
                  <span class="card-voz-nome">{{ t.titulo }}</span>
                  <span class="card-voz-qtd">{{ [t.ano, t.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</span>
                </div>
                <span class="card-voz-resumo">{{ resumoAtores(t) }}</span>
              </div>
              <svg class="card-voz-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
          <p v-else class="vazio">Nenhum título encontrado{{ listaTitulos.busca.value ? ' para essa busca' : '' }}.</p>

          <div v-if="listaTitulos.restantes.value > 0" class="carregar-mais-wrap">
            <button class="btn carregar-mais primary-line" type="button" @click="listaTitulos.carregarMais()">
              Carregar mais ({{ listaTitulos.restantes.value }})
            </button>
          </div>
        </section>

        <CreditoDublagem v-if="['dubladores', 'dublados', 'titulos'].includes(abaPessoa)" />

        <section v-if="ehAbaCredito" class="painel filmografia-painel">
          <div class="filmografia-cabecalho">
            <div>
              <div class="section-kicker">{{ rotuloCreditoAtual }}</div>
              <h2>{{ listaCreditos.filtrados.value.length }} {{ listaCreditos.filtrados.value.length === 1 ? 'título' : 'títulos' }}</h2>
            </div>

            <div v-if="filtroCreditosUtil" class="filtros">
              <button class="chip" :class="{ ativo: filtro === 'todos' }" type="button" @click="filtro = 'todos'">Tudo</button>
              <button class="chip" :class="{ ativo: filtro === 'filme' }" type="button" @click="filtro = 'filme'">Filmes</button>
              <button class="chip" :class="{ ativo: filtro === 'serie' }" type="button" @click="filtro = 'serie'">Séries</button>
            </div>
          </div>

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

          <div v-if="listaCreditos.restantes.value > 0" class="carregar-mais-wrap">
            <button class="btn carregar-mais primary-line" type="button" @click="listaCreditos.carregarMais()">
              Carregar mais ({{ listaCreditos.restantes.value }})
            </button>
          </div>
        </section>
      </main>
      <div
        v-if="biografiaAberta"
        class="modal-biografia"
        role="presentation"
        @click.self="fecharBiografia"
      >
        <section class="modal-biografia-card" role="dialog" aria-modal="true" aria-labelledby="titulo-biografia">
          <header class="modal-biografia-header">
            <div>
              <span class="section-kicker">Biografia</span>
              <h2 id="titulo-biografia">{{ pessoa.nome }}</h2>
            </div>
            <button class="modal-biografia-fechar" type="button" aria-label="Fechar biografia" title="Fechar" @click="fecharBiografia">
              ×
            </button>
          </header>
          <div class="modal-biografia-conteudo">
            <p>{{ pessoa.biografia }}</p>
          </div>
        </section>
      </div>
    </template>

    <div v-else class="carregando">
      <div class="esqueleto linha destaque"></div>
      <div class="esqueleto linha"></div>
      <div class="esqueleto linha curta"></div>
      <div class="esqueleto linha"></div>
    </div>
    <ModalComplementoPessoa
      :aberto="completando"
      :pessoa-tmdb="pessoaBase"
      :complemento="complemento"
      :sem-tmdb="semTmdb"
      :nome-atual="pessoa?.nome || ''"
      :eh-dublador="ehDublador"
      :perfil="perfilDublador"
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
          <img v-if="vozAberta.foto" class="voz-foto" :src="imagem(vozAberta.foto, 'm')" :alt="vozAberta.nome" />
          <div v-else class="voz-foto voz-foto-vazia" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </div>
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
            <img v-if="fotoAtor(a)" class="titulo-modal-ator" :src="imagem(fotoAtor(a), 'm')" :alt="a.nome" loading="lazy" />
            <div v-else class="titulo-modal-ator voz-foto-vazia" aria-hidden="true">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
            </div>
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

<style scoped>
.ator-page { min-height: 100vh; padding-bottom: 32px; }
.barra-flutuante {
  position: sticky;
top: 16px;
  z-index: 40;
  width: min(1180px, calc(100% - 24px));
  height: 58px;
margin: 16px auto -72px;
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) 42px;
  align-items: center;
gap: 8px;
padding: 8px;
  border: 1px solid rgba(244,237,224,0.14);
border-radius: 16px;
  background: rgba(20,16,10,0.62);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 18px 40px rgba(0,0,0,0.34), inset 0 1px 0 rgba(244,237,224,0.06);
}
.barra-btn {
  width: 42px; height: 42px; display: grid; place-items: center; border: 0; border-radius: 16px;
  background: rgba(244,237,224,0.05); color: var(--cream); cursor: pointer;
}
.barra-btn:hover { background: rgba(244,237,224,0.1); }
.barra-btn:disabled { opacity: 0.45; cursor: default; }
.barra-btn svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.barra-titulo { min-width: 0; text-align: left; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero {
  position: relative; min-height: 470px; padding: 104px 16px 48px; overflow: hidden; isolation: isolate;
}
.hero-backdrop, .hero-overlay { position: absolute; inset: 0; z-index: -2; }
.hero-backdrop {
  background-image: var(--backdrop); background-size: cover; background-position: center 22%; filter: blur(1px) saturate(0.86); transform: scale(1.035); opacity: 0.42;
}
.hero-overlay {
  z-index: -1;
  background: linear-gradient(180deg, rgba(20,16,10,0.66) 0%, rgba(20,16,10,0.56) 28%, var(--ink) 100%), radial-gradient(circle at 50% 15%, rgba(232,184,75,0.16), transparent 42%);
}
.hero-inner {
  width: min(1040px, 100%); margin: 0 auto; display: grid; grid-template-columns: 220px minmax(0,1fr); align-items: end; gap: 32px;
}
.poster-wrap { position: relative; }
.poster {
  display: block; width: 220px; aspect-ratio: 2 / 3; object-fit: cover; object-position: center top; border-radius: 16px;
  background: var(--ink-2); box-shadow: 0 28px 70px rgba(0,0,0,0.58), 0 0 0 1px rgba(244,237,224,0.09);
}
.poster.vazio { display: grid; place-items: center; color: var(--muted); }
.hero-info { max-width: 720px; padding-bottom: 4px; }
.tipo-label {
  display: inline-flex; padding: 8px 8px; border-radius: 999px; color: var(--teal); border: 1px solid rgba(111,168,160,0.36);
  background: rgba(20,16,10,0.34); font-size: 12px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
h1 { font-family: var(--display); font-size: clamp(32px,5vw,64px); line-height: 0.98; margin: 16px 0 16px; }

.biografia-hero {
margin: 0 0 8px; max-width: 68ch; color: rgba(246,239,221,0.82); font-size: 12px; line-height: 1.72;
  display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden;
}
.biografia-ler-mais {
padding: 0; margin-bottom: 24px; border: 0; background: transparent; color: var(--gold); font: inherit; font-size: 12px; font-weight: 700;
  letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer;
}
.biografia-ler-mais:hover { color: #f4d88c; text-decoration: underline; text-underline-offset: 3px; }
.biografia-hero.indisponivel { color: var(--muted); margin-bottom: 16px; }
.hero-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; color: rgba(246,239,221,0.78); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.acoes-pessoa { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 16px; }
.acao-imdb { margin-top: 0; }
.acao-editar-dublador, .acao-apoiar-dublador { min-height: 42px; }
.conteudo { width: min(1040px, calc(100% - 32px)); margin: -4px auto 0; }
.filmografia-painel { animation: subir 0.25s ease both; }
.filmografia-cabecalho { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-bottom: 16px; }
.section-kicker { margin-bottom: 8px; color: var(--muted); font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; }
.filmografia-cabecalho h2 { margin: 0; font-family: var(--display); font-size: 24px; line-height: 1.05; }
.filtros { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.lista-filmografia { display: flex; flex-direction: column; gap: 8px; }
.item-filmografia {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  align-items: center;
gap: 16px;
padding: 8px;
  border: 1px solid rgba(244,237,224,0.06);
border-radius: 16px;
  background: rgba(244,237,224,0.03);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, transform 0.15s;
  animation: subir 0.25s ease both;
}
.item-filmografia:hover, .item-filmografia:focus-visible {
  background: rgba(244,237,224,0.06);
  border-color: rgba(244,237,224,0.14);
  transform: translateY(-1px);
  outline: none;
}
.item-poster-wrap { position: relative; width: 64px; height: 96px; flex: 0 0 auto; }
.item-poster, .sem-poster {
  width: 64px;
  height: 96px;
  flex: 0 0 auto;
  object-fit: cover;
border-radius: 8px;
  background: var(--ink-2);
  box-shadow: 0 8px 20px rgba(0,0,0,0.25);
}
.sem-poster { display: grid; place-items: center; color: var(--muted); font-size: 12px; text-align: center; }
.poster-adulto { filter: blur(8px); }
.poster.is-falecido{
  filter: grayscale(100%);
}
.item-poster-wrap .adult-eye {
  position: absolute; z-index: 2; top: 8px; right: 8px; width: 32px; height: 32px; display: grid; place-items: center;
  border: 1px solid rgba(255,255,255,0.2); border-radius: 50%; background: rgba(10,8,5,0.72); color: var(--cream);
  opacity: 0; pointer-events: none; cursor: pointer; transition: opacity 160ms ease, transform 160ms ease;
}
.item-poster-wrap:hover .adult-eye, .item-poster-wrap .adult-eye:focus-visible { opacity: 1; pointer-events: auto; }
.item-poster-wrap .adult-eye:hover { transform: scale(1.04); background: rgba(10,8,5,0.9); }
.item-poster-wrap .adult-eye svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.item-info { min-width: 0; }
.item-titulo-linha { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; min-width: 0; }
.item-info h3 { margin: 0 0 8px; font-family: var(--display); font-size: 16px; line-height: 1.2; min-width: 0; }
.item-episodios { flex: 0 0 auto; margin-left: auto; color: var(--muted); font-family: inherit; font-size: 12px; line-height: 1; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
.item-sub { display: flex; flex-wrap: wrap; gap: 4px 8px; color: var(--muted); font-family: var(--ui); font-size: 12px; letter-spacing: 0.07em; text-transform: uppercase; }
.item-nota { color: var(--gold); font-weight: 700; }
.item-genero { margin: 8px 0 0; color: var(--teal); font-family: var(--ui); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.item-sinopse { margin: 8px 0 0; color: rgba(246,239,221,0.68); font-family: var(--ui); font-size: 12px; line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.item-seta { color: var(--muted); font-size: 24px; line-height: 1; padding: 0 4px; }

.modal-biografia {
  position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; padding: 24px;
  background: rgba(10, 8, 5, 0.78); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
}
.modal-biografia-card {
  width: min(760px, 100%); max-height: min(78vh, 720px); overflow: hidden; display: flex; flex-direction: column; min-height: 0;
  border: 1px solid rgba(244,237,224,0.12); border-radius: 16px;
  background: linear-gradient(180deg, rgba(33,27,19,0.98), rgba(20,16,10,0.98));
  box-shadow: 0 30px 90px rgba(0,0,0,0.58);
}
.modal-biografia-header {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 24px 24px 16px;
  border-bottom: 1px solid rgba(244,237,224,0.08);
}
.modal-biografia-header .section-kicker { margin-bottom: 8px; }
.modal-biografia-header h2 { margin: 0; font-family: var(--display); font-size: clamp(24px, 3vw, 32px); line-height: 1; }
.modal-biografia-fechar {
  width: 38px; height: 38px; border: 1px solid rgba(244,237,224,0.12); border-radius: 50%;
  background: rgba(244,237,224,0.05); color: var(--cream); font-size: 24px; line-height: 1; cursor: pointer;
}
.modal-biografia-fechar:hover { background: rgba(244,237,224,0.1); }
.modal-biografia-conteudo { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 24px 24px 24px; }
.modal-biografia-conteudo p { margin: 0; color: rgba(246,239,221,0.84); font-size: 12px; line-height: 1.8; white-space: pre-line; }
.carregar-mais-wrap { display: flex; justify-content: center; margin-top: 24px; }
.carregar-mais { min-width: 170px; justify-content: center; }
.vazio { color: var(--muted); font-size: 12px; margin: 16px 0 0; }
.estado { width: min(600px, calc(100% - 32px)); margin: 144px auto 0; text-align: center; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto 0; }
.carregando .linha { height: 15px; border-radius: 8px; margin: 0 auto 8px; background: rgba(244,237,224,0.06); }
.carregando .linha.destaque { width: min(220px, 45vw); height: min(330px, 56vw); border-radius: 16px; margin-bottom: 32px; }
.carregando .linha:not(.destaque) { width: min(440px, 70vw); }
.carregando .linha.curta { width: min(260px, 48vw); }
@keyframes subir { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.aviso-conteudo-adulto {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  padding: 12px 16px;
  border-radius: 8px;
  background: rgba(244, 237, 224, 0.04);
  color: var(--muted);
  font-size: 12px;
}
.link-conteudo-adulto {
  border: 0;
  padding: 0;
  background: none;
  color: var(--gold);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.link-conteudo-adulto:hover { color: var(--cream); }

@media (max-width: 760px) {
  .item-poster-wrap .adult-eye { opacity: 1; pointer-events: auto; }
  .barra-flutuante { margin-bottom: -72px; }
  .hero { min-height: auto; padding: 96px 16px 32px; }
  .hero-inner { grid-template-columns: 1fr; gap: 16px; align-items: center; }
  .poster-wrap { width: min(190px, 54vw); margin: 0 auto; }
  .poster { width: 100%; }
  .hero-info { text-align: left; }
  .acoes-pessoa { align-items: stretch; }
  .acoes-pessoa .btn { justify-content: center; }
  .filmografia-cabecalho { align-items: flex-start; flex-direction: column; }
  .filtros { justify-content: flex-start; }
}
@media (max-width: 500px) {
  .barra-flutuante { top: 8px; width: calc(100% - 16px); height: 54px; grid-template-columns: 38px minmax(0,1fr) 38px; }
  .barra-btn { width: 38px; height: 38px; }
  .hero { padding-top: 88px; }
  .conteudo { width: min(100% - 24px, 1040px); }
}

@media (max-width: 560px) {
  .modal-biografia { padding: 16px; }
  .modal-biografia-card { width: 100%; max-height: 86vh; border-radius: 16px; }
  .modal-biografia-header { padding: 16px 16px 16px; }
  .modal-biografia-conteudo { padding: 16px; }
  .modal-biografia-conteudo p { font-size: 12px; line-height: 1.72; }

  /* celular: mesmo padrão compacto dos cartões das abas de dublagem (card-voz) —
     título numa linha só com "…", textos menores e pôster menor */
  .item-filmografia { grid-template-columns: 44px minmax(0,1fr) auto; gap: 10px; padding: 10px 8px 10px 10px; }
  .item-poster-wrap { width: 44px; height: 66px; }
  .item-poster, .sem-poster { width: 44px; height: 66px; }
  .sem-poster { font-size: 9px; }
  .item-titulo-linha { gap: 8px; }
  .item-info h3 {
    margin: 0 0 3px; font-family: var(--ui); font-size: 13.5px; font-weight: 700;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .item-episodios { font-size: 10px; letter-spacing: 0.06em; }
  .item-sub { gap: 2px 6px; font-size: 10px; letter-spacing: 0.06em; font-weight: 700; }
  .item-genero {
    margin: 3px 0 0; font-size: 10.5px; letter-spacing: 0.04em;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .item-sinopse { display: none; }
  .item-seta { font-size: 20px; }
}

.item-episodios-botao {
padding: 4px 0;
  border: 0;
  background: none;
  font-family: var(--ui);
  cursor: pointer;
}
.item-episodios-botao:hover {
  color: var(--gold);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.abas-pessoa {
  position: relative; z-index: 1; /* fica acima do fundo do topo (evita o corte) */
  display: flex; gap: 8px; margin: 14px 0 18px; padding: 3px 2px;
  overflow-x: auto; scrollbar-width: none;
}
.abas-pessoa::-webkit-scrollbar { display: none; }
.aba-pessoa {
  flex: 0 0 auto; min-height: 40px; padding: 8px 16px;
  border: 1px solid rgba(244,237,224,0.1); border-radius: 999px;
  background: rgba(244,237,224,0.035); color: var(--muted);
  font: inherit; font-size: 12px; font-weight: 800; letter-spacing: 0.04em;
  cursor: pointer; white-space: nowrap;
}
.aba-pessoa span { margin-left: 4px; opacity: 0.72; }
.aba-pessoa:hover { background: rgba(244,237,224,0.07); color: var(--cream); }
.aba-pessoa.ativa { color: var(--cream); border-color: rgba(232,184,75,0.42); background: rgba(232,184,75,0.1); }
/* Aba Dubladores: mesmo cartão do elenco na página do título */
/* minmax(0, 1fr) + min-width: 0: sem isso o item da grade não encolhe abaixo do
   texto (o resumo não quebra linha) e o cartão empurra a página para fora no celular */
.lista-vozes { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.card-voz {
  display: flex; align-items: center; gap: 12px; width: 100%; min-width: 0; padding: 10px;
  border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.06);
  font: inherit; color: inherit; text-align: left; cursor: pointer;
}
.card-voz:hover, .card-voz:focus-visible { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); outline: none; }
.card-voz img, .card-voz-sem-foto {
  width: 48px; height: 48px; flex: 0 0 auto; border-radius: 50%; object-fit: cover;
  background: var(--ink-2); display: grid; place-items: center;
}
.card-voz-sem-foto svg, .card-voz-seta {
  fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.card-voz-sem-foto svg { width: 20px; height: 20px; }
.card-voz-seta { width: 17px; height: 17px; flex: 0 0 auto; }
.card-voz-info { flex: 1; min-width: 0; }
.card-voz-topo { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
.card-voz-nome { min-width: 0; max-width: 100%; font-family: var(--ui); font-size: 13px; line-height: 1.2; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-voz-qtd { flex: 0 0 auto; color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
.card-voz-resumo {
  display: block; margin-top: 3px; color: var(--muted); font-family: var(--ui); font-size: 10.5px; line-height: 1.3;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
@media (max-width: 760px) {
  .card-voz { gap: 10px; padding: 10px 8px 10px 10px; }
  .card-voz img, .card-voz-sem-foto { width: 44px; height: 44px; }
  /* em coluna, "stretch" limita o nome à largura do cartão: assim ele corta em "…"
     em vez de crescer com o texto e empurrar a tela */
  .card-voz-topo { flex-direction: column; align-items: stretch; gap: 2px; }
  .card-voz-nome { font-size: 13.5px; }
  .card-voz-qtd { font-size: 10px; letter-spacing: 0.06em; }
  .card-voz-seta { width: 14px; height: 14px; }
}
.voz-resumo {
  margin: 4px 0 0; color: var(--muted); font-size: 12px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.voz-modal-topo { display: flex; align-items: center; gap: 14px; margin: 4px 36px 18px 0; }
.voz-modal-nome { margin: 0; font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
.voz-modal-sub { margin: 4px 0 0; color: var(--muted); font-size: 12px; }
.voz-modal-lista { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; max-height: min(55vh, 520px); overflow-y: auto; overscroll-behavior: contain; }
.voz-modal-item {
  display: grid; grid-template-columns: 46px minmax(0, 1fr) auto; align-items: center; gap: 12px;
  width: 100%; padding: 8px; border-radius: 12px; font: inherit; color: inherit; text-align: left; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.voz-modal-item:hover { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); }
.voz-modal-item img, .voz-modal-sem-poster { width: 46px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; background: var(--ink-2); }
.voz-modal-info { min-width: 0; display: grid; gap: 2px; }
.voz-modal-info strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.voz-modal-info span { color: var(--muted); font-size: 11.5px; }
.voz-modal-info .voz-modal-extra { color: var(--gold); }
.voz-modal-info .voz-modal-obs { color: var(--muted); font-style: italic; }
.voz-modal-seta { width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.voz-modal-perfil { width: 100%; justify-content: center; margin-top: 14px; }
.voz-foto {
  width: 64px; height: 64px; border-radius: 50%; object-fit: cover;
  background: var(--ink-2); display: grid; place-items: center;
}
.voz-foto-vazia svg {
  width: 26px; height: 26px; fill: none; stroke: var(--muted);
  stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round;
}
.voz-extra { margin-left: 6px; color: var(--muted); }
/* Títulos dublados */
.card-titulo .card-titulo-poster, .titulo-modal-poster {
  width: 42px; height: auto; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; flex: 0 0 auto; background: var(--ink-2);
}
.titulo-modal-poster { width: 56px; }
.voz-modal-item .titulo-modal-ator {
  width: 46px; height: 46px; aspect-ratio: 1; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center;
}
.voz-modal-item .titulo-modal-ator svg { width: 20px; height: 20px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.voz-modal-item:disabled { cursor: default; }
.voz-modal-item:disabled:hover { border-color: rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.03); }
.dublagem-voz { color: var(--muted); }
.dublagem-ator {
  color: var(--cream); font-weight: 700; cursor: pointer;
  text-decoration: underline; text-decoration-color: rgba(232, 184, 75, 0.5); text-underline-offset: 2px;
}
.dublagem-ator:hover { color: var(--gold); }
.desativada-label {
  padding: 3px 9px; border-radius: 999px; border: 1px solid rgba(217, 138, 120, 0.5);
  color: #d98a78; font-family: var(--ui); font-size: 10px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
}
.sincronizar-discreto.ativo { border-color: rgba(217, 138, 120, 0.6); }
.excluir-discreto:hover:not(:disabled) { color: #d98a78 !important; border-color: rgba(217, 138, 120, 0.6) !important; }
.excluir-discreto:hover:not(:disabled) .icone-sincronizar { stroke: #d98a78; }
.sincronizar-discreto.ativo .icone-sincronizar { stroke: #d98a78; }
.id-admin {
  margin-left: 8px; vertical-align: middle; color: var(--muted);
  font-family: var(--ui); font-size: 11px; font-weight: 600; letter-spacing: 0.04em;
}
.sincronizar-discreto {
  display: inline-grid; place-items: center; width: 24px; height: 24px; margin-left: 4px; padding: 0;
  vertical-align: middle; border: 1px solid rgba(244, 237, 224, 0.12); border-radius: 50%;
  background: none; color: var(--muted); cursor: pointer; opacity: 0.7;
}
.sincronizar-discreto:hover:not(:disabled) { opacity: 1; color: var(--gold); border-color: rgba(232, 184, 75, 0.5); }
.sincronizar-discreto:disabled { cursor: default; opacity: 1; color: var(--gold); }
.sincronizar-discreto .icone-sincronizar { width: 11px; height: 11px; }
.icone-sincronizar {
  width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2;
  stroke-linecap: round; stroke-linejoin: round;
}
.icone-sincronizar.girando { animation: girar-sinc 0.8s linear infinite; }
@keyframes girar-sinc { to { transform: rotate(360deg); } }
.transferir-dublagens {
  display: inline-flex; align-items: center; gap: 6px; align-self: end; padding: 6px 12px;
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px; background: none;
  color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; cursor: pointer;
}
.transferir-dublagens:hover { color: var(--gold); border-color: rgba(232, 184, 75, 0.5); }
.transferir-dublagens svg {
  width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;
}
.etiquetas { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.situacao-label {
  display: inline-flex; padding: 5px 9px; border-radius: 999px; background: rgba(20, 16, 10, 0.34);
  font-size: 10px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
.star-label {
  padding: 3px 9px; border-radius: 999px; border: 1px solid rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.1);
  color: var(--gold); font-family: var(--ui); font-size: 10px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
}
.situacao-label.ativo { color: var(--gold); border: 1px solid rgba(232, 184, 75, 0.36); }
.situacao-label.falecido { color: var(--muted); border: 1px solid rgba(244, 237, 224, 0.2); }
.situacao-label.aposentado { color: var(--teal); border: 1px solid rgba(111, 168, 160, 0.36); }
</style>
