<script setup>
import { descricaoEstudio } from '@/utils/gerarDescricao'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { imagem, tmdb } from '@/services/tmdb'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useEstudiosStore } from '@/stores/estudios'
import { usePessoasStore } from '@/stores/pessoas'
import { useDublagensStore } from '@/stores/dublagens'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { limparNomeEstudio } from '@/services/firebase'
import { idDaPessoa } from '@/utils/pessoaLocal'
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
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import ModalBase from '@/components/ModalBase.vue'
import ModalTransferirEstudio from '@/components/ModalTransferirEstudio.vue'
import ModalEditarEstudio from '@/components/ModalEditarEstudio.vue'
import ModalDubladoresEstudio from '@/components/ModalDubladoresEstudio.vue'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const conta = useContaStore()
const estudiosStore = useEstudiosStore()
const pessoas = usePessoasStore()
const dublagensStore = useDublagensStore()

const id = computed(() => String(route.params.id || ''))
const estudo = ref(null)
const obras = ref([])
const dubladores = ref([])
const erro = ref(false)
const carregando = ref(true)
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const desativado = computed(() => estudo.value?.desativado === true)
const situacao = computed(() => (estudo.value?.situacao === 'encerrado' ? 'encerrado' : 'ativo'))
const ROTULO_SITUACAO = { ativo: 'Em atividade', encerrado: 'Encerrado' }

/* ---------------- Abas (mesmo padrão da página do ator) ---------------- */
const abaEstudio = useAbaNaUrl({ validas: ['titulos', 'dubladores'], padrao: 'titulos' })
const abasEstudio = computed(() => [
  { id: 'titulos', rotulo: 'Títulos', total: obras.value.length },
  { id: 'dubladores', rotulo: 'Dubladores', total: dubladores.value.length },
].filter((a) => a.total || a.id === 'titulos'))

/* Títulos */
const tipoTitulos = ref('todos')
const filtroTitulosUtil = computed(() => obras.value.some((o) => o.tipo === 'filme') && obras.value.some((o) => o.tipo === 'serie'))
// linha do tempo: mais recentes primeiro, agrupados por década (sem ano vão para o fim)
const obrasPorAno = computed(() => [...obras.value].sort((a, b) => Number(b.ano || 0) - Number(a.ano || 0)))
const decadaDe = (o) => (Number(o.ano) > 1900 ? Math.floor(Number(o.ano) / 10) * 10 : null)
const rotuloDecada = (d) => (!d ? 'Sem data' : d < 2000 ? `Anos ${d % 100}` : `Anos ${d}`) // Anos 90 · Anos 2010
const listaTitulos = useListaPesquisavel(obrasPorAno, {
  textoDe: (o) => [o.titulo, o.ano],
  filtro: (o) => tipoTitulos.value === 'todos' || o.tipo === tipoTitulos.value,
  porPagina: 12,
})
watch(tipoTitulos, () => listaTitulos.voltarAoInicio())
// grupos dos títulos visíveis (paginação continua valendo) + total de cada década no filtro
const decadasVisiveis = computed(() => {
  const totais = new Map()
  for (const o of listaTitulos.filtrados.value) totais.set(decadaDe(o), (totais.get(decadaDe(o)) || 0) + 1)
  const grupos = []
  for (const o of listaTitulos.visiveis.value) {
    const d = decadaDe(o)
    let g = grupos[grupos.length - 1]
    if (!g || g.decada !== d) { g = { decada: d, rotulo: rotuloDecada(d), total: totais.get(d) || 0, itens: [] }; grupos.push(g) }
    g.itens.push(o)
  }
  return grupos
})
// resumo da trajetória: títulos por década (barra proporcional)
const resumoDecadas = computed(() => {
  const totais = new Map()
  for (const o of listaTitulos.filtrados.value) {
    const d = decadaDe(o)
    if (d) totais.set(d, (totais.get(d) || 0) + 1)
  }
  const maior = Math.max(1, ...totais.values())
  return [...totais].sort((a, b) => a[0] - b[0]).map(([d, n]) => ({ decada: d, rotulo: d < 2000 ? `${d % 100}` : `${d}`, total: n, pct: Math.round((n / maior) * 100) }))
})

/* Dubladores que trabalharam no estúdio (vêm do mesmo índice, sem leitura extra) */
const tituloPorChave = computed(() => new Map(obras.value.map((o) => [o.chave, o])))
const titulosDoDublador = (d) => d.obras.map((c) => tituloPorChave.value.get(c)?.titulo).filter(Boolean)
const listaDubladores = useListaPesquisavel(dubladores, {
  textoDe: (d) => [d.nome, ...titulosDoDublador(d)],
  porPagina: 20,
})
/*
 * Foto do dublador: complemento local (prevalece quando marcado "Meu", e é a única
 * para quem não tem TMDB) > foto copiada no índice > foto buscada no TMDB.
 * O TMDB só é consultado para quem aparece na tela sem foto nenhuma (fica em cache).
 */
const fotosTmdb = ref({}) // id TMDB -> caminho | null
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto || fotosTmdb.value[d.id] || null)
async function buscarFotosTmdb(lista) {
  const faltam = lista.filter((d) => d.id && !d.foto && !(d.id in fotosTmdb.value) && !pessoas.fotoDe(d.id))
  if (!faltam.length) return
  fotosTmdb.value = { ...fotosTmdb.value, ...Object.fromEntries(faltam.map((d) => [d.id, null])) } // evita repetir
  const achadas = await Promise.all(faltam.map((d) =>
    tmdb(`person/${d.id}`).then((p) => [d.id, p?.profile_path || null]).catch(() => [d.id, null])))
  fotosTmdb.value = { ...fotosTmdb.value, ...Object.fromEntries(achadas) }
}
const resumoTitulos = (d, max = 3) => {
  const nomes = titulosDoDublador(d)
  return nomes.slice(0, max).join(' · ') + (nomes.length > max ? ` +${nomes.length - max}` : '')
}
// fotos só de quem aparece na tela (um lote por página da lista)
watch(() => listaDubladores.visiveis.value, async (lista) => {
  const ids = lista.map(idDaPessoa).filter(Boolean)
  if (!ids.length) return
  await pessoas.carregarVarios(ids) // primeiro o local, para não ir ao TMDB à toa
  buscarFotosTmdb(lista)
}, { immediate: true })

function abrirDublador(d) {
  const pessoaId = idDaPessoa(d)
  if (pessoaId) router.push({ name: 'ator', params: { id: pessoaId } })
}

/* Obras do dublador neste estúdio (modal ao tocar no card) */
const dubladorAberto = ref(null)
const obrasDoDubladorAberto = computed(() => {
  const d = dubladorAberto.value
  if (!d) return []
  return d.obras
    .map((c) => {
      const obra = tituloPorChave.value.get(c)
      if (!obra) return null
      const papeis = (d.papeis?.[c] || [])
        .map((p) => [p.personagem, p.atorNome && `(${p.atorNome})`].filter(Boolean).join(' '))
        .filter(Boolean)
      return { ...obra, papeis }
    })
    .filter(Boolean)
})
function abrirObraDoDublador(obra) {
  dubladorAberto.value = null
  ui.abrirDetalhes(obra)
}
function abrirPerfilDoDublador() {
  const d = dubladorAberto.value
  dubladorAberto.value = null
  abrirDublador(d)
}

/* ---------------- Descrição (Ler mais) ---------------- */
const descricaoAberta = ref(false)
const podeExpandirDescricao = computed(() => (estudo.value?.descricao?.length ?? 0) > 320)
function abrirDescricao() {
  if (estudo.value?.descricao) descricaoAberta.value = true
}

const linkSite = computed(() => {
  const site = String(estudo.value?.site || '').trim()
  if (!site) return ''
  return /^https?:\/\//i.test(site) ? site : `https://${site}`
})

/* ---------------- Admin ---------------- */
const editando = ref(false)
const descricaoGerada = computed(() => descricaoEstudio(estudo.value?.nome, obras.value, dubladores.value))

/* Admin: o "⋮" ao lado do nome abre a folha com as ações */
const menuAdmin = ref(false)
const opcoesAdmin = computed(() => [
  { id: 'editar', icone: 'editar', rotulo: 'Editar estúdio', descricao: 'Logo, descrição, dados e importação da wiki' },
  {
    id: 'desativar',
    icone: 'desativar',
    rotulo: desativado.value ? 'Reativar estúdio' : 'Desativar estúdio',
    descricao: desativado.value ? 'Volta a aparecer no seletor de estúdios' : 'Some do seletor de estúdios (duplicado, nome errado)',
  },
])
function escolherAdmin(acao) {
  if (acao === 'editar') editando.value = true
  else if (acao === 'desativar') alternarDesativado()
}
const salvandoEdicao = ref(false)
const alternandoDesativado = ref(false)

async function alternarDesativado() {
  if (!ehAdmin.value || alternandoDesativado.value || !estudo.value) return
  const agoraDesativado = !desativado.value
  if (agoraDesativado && !(await ui.confirmar({
    grupo: 'Estúdio',
    titulo: `Desativar ${estudo.value.nome}?`,
    mensagem: 'O estúdio deixa de aparecer no seletor e nas listas de estúdios. Os trabalhos já cadastrados continuam preservados e o estúdio pode ser reativado aqui.',
    confirmar: 'Desativar',
    perigo: true,
  }))) return

  alternandoDesativado.value = true
  try {
    const ok = await estudiosStore.definirDesativado(estudo.value.id, estudo.value.nome, agoraDesativado)
    if (ok) estudo.value = { ...estudo.value, desativado: agoraDesativado }
    ui.avisar(ok ? (agoraDesativado ? 'Estúdio desativado' : 'Estúdio reativado') : 'Não foi possível alterar agora')
  } finally {
    alternandoDesativado.value = false
  }
}

async function salvarEdicao(dados) {
  if (!estudo.value || !dados?.nome || salvandoEdicao.value) return
  const anterior = estudo.value
  salvandoEdicao.value = true
  try {
    const novo = await estudiosStore.salvarEdicao(anterior.id, dados)
    if (!novo) {
      ui.avisar('Não foi possível editar o estúdio agora')
      return
    }
    editando.value = false
    estudo.value = { ...anterior, ...novo }
    ui.avisar('Estúdio atualizado')
    if (novo.id !== anterior.id) router.replace({ name: 'estudio', params: { id: novo.id } })
  } finally {
    salvandoEdicao.value = false
  }
}

/* Transferir dublagens para outro estúdio (duplicado, nome errado) */
const transferindo = ref(false)
const salvandoTransferencia = ref(false)
async function transferirDublagens({ destino, chaves, desativarOrigem }) {
  if (!estudo.value || salvandoTransferencia.value) return
  salvandoTransferencia.value = true
  try {
    const resultado = await estudiosStore.transferir(estudo.value, destino, { chaves, desativarOrigem })
    if (!resultado) {
      ui.avisar('Não foi possível transferir agora')
      return
    }
    transferindo.value = false
    const total = resultado.obras.length
    // o resumo dos estúdios é refeito pelo servidor em alguns segundos
    ui.avisar(`${total} ${total === 1 ? 'título transferido' : 'títulos transferidos'} para ${resultado.destino.nome}. As páginas dos estúdios atualizam em instantes.`)
    if (desativarOrigem || !chaves) router.push({ name: 'estudio', params: { id: resultado.destino.id } })
    else tirarTitulos(resultado.obras)
  } finally {
    salvandoTransferencia.value = false
  }
}

/* ---------------- Dubladores de um título (modal) ---------------- */
const obraAberta = ref(null)
const dubladoresObra = ref([])
const carregandoDubladores = ref(false)

async function abrirObra(obra) {
  if (!obra?.chave) return
  obraAberta.value = obra
  dubladoresObra.value = []
  carregandoDubladores.value = true
  try {
    const dados = await dublagensStore.carregar(obra.chave)
    if (obraAberta.value?.chave !== obra.chave) return
    const grupos = new Map()
    for (const valor of Object.values(dados || {})) {
      const lista = Array.isArray(valor?.lista) ? valor.lista : (valor?.nome ? [valor] : [])
      for (const d of lista) {
        if (!d?.nome) continue
        const pessoaId = idDaPessoa(d)
        const chave = pessoaId ? `id:${pessoaId}` : `nome:${String(d.nome).toLowerCase()}`
        const grupo = grupos.get(chave) || { ...d, _chave: chave, temporadas: d.temporadas || [] }
        if (d.estudio) grupo.estudio = d.estudio
        if (d.observacao) grupo.observacao = d.observacao
        if (d.temporadas?.length && !grupo.temporadas?.length) grupo.temporadas = d.temporadas
        grupos.set(chave, grupo)
      }
    }
    dubladoresObra.value = [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  } catch (e) {
    console.warn('[Must Watch] Não foi possível carregar os dubladores do trabalho:', e)
    dubladoresObra.value = []
  } finally {
    if (obraAberta.value?.chave === obra.chave) carregandoDubladores.value = false
  }
}

function abrirDubladorDaObra(dublador) {
  obraAberta.value = null
  abrirDublador(dublador)
}

/* ---------------- Navegação ---------------- */
function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/busca')
}

async function compartilhar() {
  if (!estudo.value) return
  const url = window.location.href
  try {
    if (navigator.share) {
      await navigator.share({ title: estudo.value.nome, text: `Veja ${estudo.value.nome} no Must Watch`, url })
      return
    }
    await navigator.clipboard.writeText(url)
    ui.avisar('Link copiado')
  } catch {
    /* cancelamento do compartilhamento não é erro */
  }
}

/* ---------------- Carregamento ---------------- */
// tira da tela os títulos que saíram do estúdio (sem reler: o resumo do servidor chega depois)
function tirarTitulos(chaves) {
  const fora = new Set((chaves || []).map(String))
  obras.value = obras.value.filter((o) => !fora.has(o.chave))
  dubladores.value = dubladores.value
    .map((d) => ({ ...d, obras: d.obras.filter((c) => !fora.has(c)) }))
    .filter((d) => d.obras.length)
}

watch(
  id,
  async (valor) => {
    carregando.value = true
    erro.value = false
    estudo.value = null
    obras.value = []
    dubladores.value = []
    tipoTitulos.value = 'todos'
    listaTitulos.limpar()
    listaDubladores.limpar()

    if (!valor) {
      router.replace('/busca')
      return
    }

    try {
      const resultado = await estudiosStore.carregarObras(valor)
      if (id.value !== valor) return
      const nome = resultado?.nome || limparNomeEstudio(valor.replace(/-/g, ' ')) || 'Estúdio'
      estudo.value = { ...(resultado?.estudo || { id: valor }), nome, desativado: resultado?.desativado === true }
      obras.value = resultado?.obras || []
      dubladores.value = resultado?.dubladores || []
      document.title = `${nome} — Must Watch`
    } catch (e) {
      console.warn('[Must Watch] Não foi possível carregar o estúdio:', e)
      erro.value = true
    } finally {
      if (id.value === valor) carregando.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="detalhes-page ator-page estudio-page">
    <BarraFlutuante
      :titulo="estudo?.nome"
      titulo-fallback="Estúdio"
      :compartilhar-desabilitado="!estudo"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro" class="estado detalhe-erro">
      <h2>Não foi possível carregar o estúdio</h2>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn secondary radius-md medium" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="estudo">
      <section class="hero hero-topo" :style="estudo.logo ? { '--backdrop': `url(${estudo.logo})` } : undefined">
        <div class="hero-backdrop" aria-hidden="true"></div>
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <div class="poster poster-estudio" :class="{ 'is-encerrado': situacao === 'encerrado' }">
              <img v-if="estudo.logo" :src="estudo.logo" :alt="`Logo de ${estudo.nome}`" />
              <svg v-else viewBox="0 0 64 64" aria-hidden="true">
                <path d="M10 58h44" />
                <path d="M14 58V25l18-13 18 13v33" />
                <path d="M9 25h46" />
                <path d="M20 58V39h24v19" />
                <path d="M22 31h4M30 31h4M38 31h4" />
                <path d="M25 39v19M39 39v19" />
              </svg>
            </div>
          </div>

          <div class="hero-info">
            <div class="etiquetas">
              <RouterLink class="tipo-label tipo-link" :to="{ name: 'estudios' }" title="Ver todos os estúdios">Estúdio de dublagem</RouterLink>
              <span class="situacao-label" :class="situacao === 'encerrado' ? 'falecido' : 'ativo'">{{ ROTULO_SITUACAO[situacao] }}</span>
              <span v-if="ehAdmin && desativado" class="desativada-label" title="Não aparece no seletor de estúdios">Desativado</span>
            </div>

            <h1>
              {{ estudo.nome }}
              <small v-if="ehAdmin" class="id-admin" title="Id do estúdio">{{ estudo.id }}</small>
              <BotaoMaisAcoes
                v-if="ehAdmin"
                compacto
                :ocupado="alternandoDesativado"
                :rotulo="`Ações de admin para ${estudo.nome}`"
                @click="menuAdmin = true"
              />
            </h1>

            <p v-if="estudo.descricao" class="biografia-hero">{{ estudo.descricao }}</p>
            <p v-else class="biografia-hero indisponivel">Descrição não disponível.</p>

            <button
              v-if="estudo.descricao && podeExpandirDescricao"
              class="biografia-ler-mais"
              type="button"
              @click="abrirDescricao"
            >
              Ler mais
            </button>

            <div class="hero-meta">
              <span v-if="estudo.fundacao">Fundação: {{ estudo.fundacao }}</span>
              <span v-if="estudo.encerramento">Encerramento: {{ estudo.encerramento }}</span>
              <span v-if="estudo.localizacao">{{ estudo.localizacao }}</span>
              <span v-if="estudo.fundadores">Fundadores: {{ estudo.fundadores }}</span>
            </div>

            <div v-if="linkSite || estudo.fonte?.url" class="acoes-pessoa">
              <a v-if="linkSite" class="btn primary radius-md medium acao-imdb" :href="linkSite" target="_blank" rel="noopener noreferrer">
                Site oficial
              </a>
              <a v-if="estudo.fonte?.url" class="btn secondary radius-md medium" :href="estudo.fonte.url" target="_blank" rel="noopener">
                Ver na Dublagem Wiki
              </a>
            </div>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <nav v-if="abasEstudio.length > 1" class="abas-pessoa" role="tablist" aria-label="Seções do estúdio">
          <button
            v-for="a in abasEstudio"
            :key="a.id"
            class="aba-pessoa"
            :class="{ ativa: abaEstudio === a.id }"
            type="button"
            role="tab"
            :aria-selected="abaEstudio === a.id"
            @click="abaEstudio = a.id"
          >{{ a.rotulo }} <span>{{ a.total }}</span></button>
        </nav>

        <!-- Títulos dublados no estúdio (dubladores no modal) -->
        <section v-if="abaEstudio === 'titulos'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Títulos dublados" :total="listaTitulos.filtrados.value.length" singular="título" plural="títulos">
            <button
              v-if="ehAdmin && obras.length"
              class="transferir-dublagens"
              type="button"
              title="Passar estas dublagens para outro estúdio (duplicado, nome errado)"
              @click="transferindo = true"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>
              Transferir
            </button>
            <FiltroTipo v-if="filtroTitulosUtil" v-model="tipoTitulos" />
          </CabecalhoPainel>

          <BuscaLista v-model="listaTitulos.busca.value" placeholder="Buscar por título ou ano" rotulo="Buscar nos títulos" />

          <!-- trajetória do estúdio: títulos por década -->
          <div v-if="resumoDecadas.length > 1 && !listaTitulos.busca.value" class="decadas d-flex align-end gap-sx p-bl-sx p-i-default m-b-default radius-default overflow-x-auto" aria-label="Títulos por década">
            <div v-for="d in resumoDecadas" :key="d.decada" class="decada-col" :title="`${d.total} ${d.total === 1 ? 'título' : 'títulos'} nos anos ${d.decada}`">
              <span class="decada-barra"><span :style="{ height: `${Math.max(d.pct, 6)}%` }" /></span>
              <small>{{ d.rotulo }}</small>
            </div>
          </div>

          <template v-for="g in decadasVisiveis" :key="g.decada ?? 'sem'">
            <h3 class="decada-titulo m-t-default m-b-sx">{{ g.rotulo }} <span class="m-l-sx">{{ g.total }}</span></h3>
            <div class="lista-vozes">
            <CartaoVoz
              v-for="t in g.itens"
              :key="t.chave"
              :title="`Ver os dubladores de ${t.titulo}`"
              @click="abrirObra(t)"
              :nome="t.titulo"
              :detalhe="[t.ano, t.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ')"
              :resumo="`${t.totalDubladores} ${t.totalDubladores === 1 ? 'dublador cadastrado' : 'dubladores cadastrados'}`"
              formato="poster"
              :poster="t.poster"
            />
            </div>
          </template>
          <p v-if="!listaTitulos.visiveis.value.length" class="vazio">
            {{ obras.length ? `Nenhum título encontrado${listaTitulos.busca.value ? ' para essa busca' : ' para este filtro'}.` : 'Nenhum título cadastrado para este estúdio ainda.' }}
          </p>

          <BotaoCarregarMais v-if="listaTitulos.restantes.value > 0" :restantes="listaTitulos.restantes.value" @carregar="listaTitulos.carregarMais()" />
        </section>

        <!-- Dubladores que trabalharam no estúdio -->
        <section v-if="abaEstudio === 'dubladores'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Dubladores" :total="listaDubladores.filtrados.value.length" singular="dublador" plural="dubladores" />

          <BuscaLista v-model="listaDubladores.busca.value" placeholder="Buscar por dublador ou título" rotulo="Buscar nos dubladores" />

          <div v-if="listaDubladores.visiveis.value.length" class="lista-vozes">
            <CartaoVoz
              v-for="d in listaDubladores.visiveis.value"
              :key="d.id || d.local"
              :title="`Ver os títulos de ${d.nome} no estúdio`"
              @click="dubladorAberto = d"
              :nome="d.nome"
              :detalhe="`${d.obras.length} ${d.obras.length === 1 ? 'título' : 'títulos'}`"
              :resumo="resumoTitulos(d)"
              :foto="fotoDe(d)"
            />
          </div>
          <p v-else class="vazio">Nenhum dublador encontrado para essa busca.</p>

          <BotaoCarregarMais v-if="listaDubladores.restantes.value > 0" :restantes="listaDubladores.restantes.value" @carregar="listaDubladores.carregarMais()" />
        </section>

        <CreditoDublagem :url="estudo.fonte?.url || ''" />
      </main>

      <ModalAcoes
        :aberto="menuAdmin"
        :titulo="estudo.nome"
        :subtitulo="`Estúdio · ${estudo.id}`"
        :opcoes="opcoesAdmin"
        @escolher="escolherAdmin"
        @fechar="menuAdmin = false"
      />
      <ModalBiografia :aberto="descricaoAberta" rotulo="Sobre o estúdio" :titulo="estudo.nome" :texto="estudo.descricao" @fechar="descricaoAberta = false" />
    </template>

    <div v-else-if="carregando" class="carregando">
      <div class="esqueleto linha destaque"></div>
      <div class="esqueleto linha"></div>
      <div class="esqueleto linha curta"></div>
      <div class="esqueleto linha"></div>
    </div>

    <ModalEditarEstudio
      :aberto="editando"
      :estudo="estudo"
      :salvando="salvandoEdicao"
      :texto-gerado="descricaoGerada"
      @fechar="editando = false"
      @salvar="salvarEdicao"
    />

    <ModalBase :aberto="Boolean(dubladorAberto)" :camada="250" rotulo="Títulos do dublador" @fechar="dubladorAberto = null">
      <template v-if="dubladorAberto">
        <div class="voz-modal-topo">
          <FotoPessoa :foto="fotoDe(dubladorAberto)" :alt="dubladorAberto.nome" :tamanho="64" />
          <div>
            <h2 class="voz-modal-nome">{{ dubladorAberto.nome }}</h2>
            <p class="voz-modal-sub">
              {{ obrasDoDubladorAberto.length }} {{ obrasDoDubladorAberto.length === 1 ? 'título' : 'títulos' }} na {{ estudo?.nome }}
            </p>
          </div>
        </div>

        <div class="voz-modal-lista">
          <button
            v-for="o in obrasDoDubladorAberto"
            :key="o.chave"
            class="voz-modal-item"
            type="button"
            @click="abrirObraDoDublador(o)"
          >
            <img v-if="o.poster" :src="imagem(o.poster, 'm')" :alt="`Pôster de ${o.titulo}`" loading="lazy" />
            <div v-else class="voz-modal-sem-poster" aria-hidden="true"></div>
            <div class="voz-modal-info">
              <strong>{{ o.titulo }}</strong>
              <span>{{ [o.ano, o.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</span>
              <span v-if="o.papeis.length" class="voz-modal-extra">{{ o.papeis.join(' · ') }}</span>
            </div>
            <svg class="voz-modal-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>

        <button
          v-if="idDaPessoa(dubladorAberto)"
          class="btn medium radius-md primary voz-modal-perfil full-width"
          type="button"
          @click="abrirPerfilDoDublador"
        >Ver página de {{ dubladorAberto.nome }}</button>
      </template>
    </ModalBase>

    <ModalTransferirEstudio
      :aberto="transferindo"
      :origem="estudo"
      :obras="obras"
      :salvando="salvandoTransferencia"
      @confirmar="transferirDublagens"
      @fechar="transferindo = false"
    />

    <ModalDubladoresEstudio
      :aberto="Boolean(obraAberta)"
      :obra="obraAberta"
      :lista="dubladoresObra"
      :carregando="carregandoDubladores"
      :fonte="obraAberta ? dublagensStore.fonteDe(obraAberta.chave) : null"
      @abrir="abrirDubladorDaObra"
      @fechar="obraAberta = null"
    />
  </div>
</template>

<style scoped lang="scss">

/* só do Estúdio */

.estudio-page .desativada-label { padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(217,138,120,.5); color: #d98a78; font-family: var(--ui); font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.estudio-page .poster-estudio {
  display: grid;
  place-items: center;
  color: var(--gold);
  background:
    radial-gradient(circle at 50% 30%, rgba(232,184,75,0.16), transparent 55%),
    var(--ink-2);
}
.estudio-page .poster-estudio { overflow: hidden; }
.estudio-page .tipo-link { text-decoration: none; }
.estudio-page .tipo-link:hover { color: var(--gold); border-color: var(--gold); }
.estudio-page .poster-estudio img { width: 82%; height: 82%; object-fit: contain; }
.estudio-page .poster-estudio.is-encerrado img { filter: grayscale(100%); }
.estudio-page .hero-backdrop { background-size: contain; background-repeat: no-repeat; opacity: 0.18; filter: blur(18px); }
.estudio-page .poster-estudio svg {
  width: 76px;
  height: 76px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.35;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.decadas { height: 88px; background: rgba(244, 237, 224, 0.03); }
.decada-col { flex: 1 0 34px; display: grid; justify-items: center; gap: 4px; height: 100%; grid-template-rows: 1fr auto; }
.decada-barra { display: flex; align-items: flex-end; width: 100%; max-width: 28px; height: 100%; }
.decada-barra span { width: 100%; border-radius: 6px 6px 2px 2px; background: linear-gradient(180deg, var(--gold), rgba(232, 184, 75, 0.45)); }
.decada-col small { color: var(--muted); font-size: 10px; font-weight: 700; }
.decada-titulo { font-family: var(--display); font-size: 15px; font-weight: 700; }
.decada-titulo span { color: var(--muted); font-family: var(--ui); font-size: 12px; }
</style>
