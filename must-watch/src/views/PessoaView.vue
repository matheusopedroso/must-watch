<script setup>
import { origemFoto } from '@/utils/origemFoto'
import ModalSolicitarRemocao from '@/components/ModalSolicitarRemocao.vue'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { seoPessoa } from '@/utils/seo'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { detalhesAtor, imagem, resumoSerie } from '@/services/tmdb'
import ModalEpisodiosPessoa from '@/components/ModalEpisodiosPessoa.vue'
import ModalTransferirDublagens from '@/components/ModalTransferirDublagens.vue'
import ModalComplementoPessoa from '@/components/ModalComplementoPessoa.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import ModalBiografia from '@/components/ModalBiografia.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import AbaVozes from '@/components/pessoa/AbaVozes.vue'
import AbaTitulosDublados from '@/components/pessoa/AbaTitulosDublados.vue'
import AbaCreditos from '@/components/pessoa/AbaCreditos.vue'
import ModalVozObras from '@/components/pessoa/ModalVozObras.vue'
import ModalTituloDublado from '@/components/pessoa/ModalTituloDublado.vue'
import { useDublagemDaPessoa } from '@/composables/useDublagemDaPessoa'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { ehIdLocal } from '@/utils/pessoaLocal'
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

/* dublagem: grupos por dublador, por ator dublado e por obra (as abas e modais usam) */
const { vozes: vozesDoAtor, atoresDublados, titulos: titulosDublados } = useDublagemDaPessoa(dubladoresDoAtor, dublagens)
const vozAberta = ref(null)     // modal: obras de um dublador/ator
const tituloAberto = ref(null)  // modal: atores dublados numa obra
function abrirObra(obra) {
  vozAberta.value = null
  tituloAberto.value = null
  ui.abrirDetalhes(obra)
}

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

  // As abas de dublagem ficam logo após Atuação: Atores dublados,
  // Títulos dublados e, depois, Dubladores.
  const abasDublagem = [
    atoresDublados.value.length && { id: 'dublados', rotulo: 'Atores dublados', total: atoresDublados.value.length },
    titulosDublados.value.length && { id: 'titulos', rotulo: 'Títulos dublados', total: titulosDublados.value.length },
    vozesDoAtor.value.length && { id: 'dubladores', rotulo: 'Dubladores', total: vozesDoAtor.value.length },
  ].filter(Boolean)

  const indiceAtuacao = creditos.findIndex((aba) => aba.id === 'atuacao')
  if (indiceAtuacao >= 0) {
    creditos.splice(indiceAtuacao + 1, 0, ...abasDublagem)
  } else {
    creditos.push(...abasDublagem)
  }

  return creditos.filter(Boolean)
})

const rotuloCreditoAtual = computed(() => rotulosCreditosPessoa[abaPessoa.value] || 'Filmografia')
const ehAbaCredito = computed(() => Object.prototype.hasOwnProperty.call(rotulosCreditosPessoa, abaPessoa.value))

function abrirPessoa(pessoaId) {
  if (!pessoaId) return
  vozAberta.value = null
  tituloAberto.value = null
  router.push({ name: 'ator', params: { id: pessoaId } })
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
const biografiaAberta = ref(false)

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

function abrirBiografia() {
  if (pessoa.value?.biografia) biografiaAberta.value = true
}


watch(
  id,
  async (valor) => {
    pessoaBase.value = null
    erro.value = false
    biografiaAberta.value = false
    if (!valor) {
      router.replace('/busca')
      return
    }
    dublagens.value = []
    perfilDublador.value = null
    dubladoresDoAtor.value = []
    vozAberta.value = null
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
          <TrilhoComSetas
            largura="max-content"
            espaco="8px"
            espaco-movel="8px"
            rotulo="Seções da pessoa"
          >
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
          </TrilhoComSetas>
        </nav>

        <!-- cada tipo de aba é um componente (components/pessoa); :key="id" recomeça a busca ao trocar de pessoa -->
        <AbaVozes
          v-if="abaPessoa === 'dubladores'"
          :key="`vozes-${id}`"
          :grupos="vozesDoAtor"
          rotulo="Dubladores"
          singular="dublador"
          plural="dubladores"
          placeholder="Buscar por dublador, título ou personagem"
          vazio="Nenhum dublador encontrado para essa busca."
          @abrir="vozAberta = $event"
        />

        <AbaVozes
          v-if="abaPessoa === 'dublados'"
          :key="`dublados-${id}`"
          :grupos="atoresDublados"
          rotulo="Atores dublados"
          singular="ator"
          plural="atores"
          placeholder="Buscar por ator, título ou personagem"
          vazio="Nenhum ator encontrado para essa busca."
          @abrir="vozAberta = $event"
        >
          <template #acoes>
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
          </template>
        </AbaVozes>

        <AbaTitulosDublados
          v-if="abaPessoa === 'titulos'"
          :key="`titulos-${id}`"
          :titulos="titulosDublados"
          :nome-pessoa="pessoa?.nome || ''"
          @abrir="tituloAberto = $event"
        />

        <CreditoDublagem v-if="['dubladores', 'dublados', 'titulos'].includes(abaPessoa)" />

        <AbaCreditos
          v-if="ehAbaCredito"
          :key="`creditos-${id}`"
          :aba="abaPessoa"
          :rotulo="rotuloCreditoAtual"
          :obras="creditosPessoa[abaPessoa] || []"
          :tem-adulto-oculto="Boolean(pessoa.obras?.some((obra) => obra.adulto))"
          @episodios="abrirEpisodios"
        />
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

    <ModalVozObras
      :voz="vozAberta"
      :nome-pessoa="pessoa?.nome || ''"
      @abrir-obra="abrirObra"
      @abrir-pessoa="abrirPessoa"
      @fechar="vozAberta = null"
    />

    <ModalTituloDublado
      :titulo="tituloAberto"
      :nome-pessoa="pessoa?.nome || ''"
      @abrir-obra="abrirObra"
      @abrir-pessoa="abrirPessoa"
      @fechar="tituloAberto = null"
    />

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
.credito-foto {
  margin: 8px 0 0; color: var(--muted); font-family: var(--ui); font-size: 10.5px; text-align: center;
}
.credito-foto a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.credito-foto a:hover { color: var(--gold); }
.pedir-remocao {
  display: block; margin: 4px auto 0; padding: 4px 4px; border: none; background: none; cursor: pointer;
  color: var(--muted); font-family: var(--ui); font-size: 10.5px; text-decoration: underline; text-underline-offset: 2px; opacity: 0.75;
}
.pedir-remocao:hover { color: var(--gold); opacity: 1; }
</style>
