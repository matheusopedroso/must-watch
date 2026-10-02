<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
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
const listaTitulos = useListaPesquisavel(obras, {
  textoDe: (o) => [o.titulo, o.ano],
  filtro: (o) => tipoTitulos.value === 'todos' || o.tipo === tipoTitulos.value,
  porPagina: 12,
})
watch(tipoTitulos, () => listaTitulos.voltarAoInicio())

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
  if (!estudo.value?.descricao) return
  descricaoAberta.value = true
  document.body.style.overflow = 'hidden'
}
function fecharDescricao() {
  descricaoAberta.value = false
  document.body.style.overflow = ''
}
const tratarTecla = (event) => { if (event.key === 'Escape' && descricaoAberta.value) fecharDescricao() }
window.addEventListener('keydown', tratarTecla)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', tratarTecla)
  document.body.style.overflow = ''
})

const linkSite = computed(() => {
  const site = String(estudo.value?.site || '').trim()
  if (!site) return ''
  return /^https?:\/\//i.test(site) ? site : `https://${site}`
})

/* ---------------- Admin ---------------- */
const editando = ref(false)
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
    ui.avisar(`${total} ${total === 1 ? 'título transferido' : 'títulos transferidos'} para ${resultado.destino.nome}`)
    if (desativarOrigem || !chaves) router.push({ name: 'estudio', params: { id: resultado.destino.id } })
    else recarregar()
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
async function recarregar() {
  const valor = id.value
  try {
    const resultado = await estudiosStore.carregarObras(valor)
    if (id.value !== valor) return
    obras.value = resultado?.obras || []
    dubladores.value = resultado?.dubladores || []
  } catch (e) {
    console.warn('[Must Watch] Não foi possível recarregar o estúdio:', e)
  }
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
      <section class="hero" :style="estudo.logo ? { '--backdrop': `url(${estudo.logo})` } : undefined">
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
              <button
                v-if="ehAdmin"
                class="sincronizar-discreto"
                type="button"
                title="Editar (logo, descrição, dados e importação da wiki)"
                aria-label="Editar estúdio"
                @click="editando = true"
              >
                <svg class="icone-sincronizar" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />
                </svg>
              </button>
              <button
                v-if="ehAdmin"
                class="sincronizar-discreto"
                :class="{ ativo: desativado }"
                type="button"
                :disabled="alternandoDesativado"
                :title="desativado ? 'Reativar estúdio' : 'Desativar estúdio (duplicado, nome errado)'"
                :aria-label="desativado ? 'Reativar estúdio' : 'Desativar estúdio'"
                @click="alternarDesativado"
              >
                <svg class="icone-sincronizar" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" />
                </svg>
              </button>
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
          <div class="filmografia-cabecalho">
            <div>
              <div class="section-kicker">Títulos dublados</div>
              <h2>{{ listaTitulos.filtrados.value.length }} {{ listaTitulos.filtrados.value.length === 1 ? 'título' : 'títulos' }}</h2>
            </div>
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
            <div v-if="filtroTitulosUtil" class="filtros">
              <button class="chip" :class="{ ativo: tipoTitulos === 'todos' }" type="button" @click="tipoTitulos = 'todos'">Tudo</button>
              <button class="chip" :class="{ ativo: tipoTitulos === 'filme' }" type="button" @click="tipoTitulos = 'filme'">Filmes</button>
              <button class="chip" :class="{ ativo: tipoTitulos === 'serie' }" type="button" @click="tipoTitulos = 'serie'">Séries</button>
            </div>
          </div>

          <BuscaLista v-model="listaTitulos.busca.value" placeholder="Buscar por título ou ano" rotulo="Buscar nos títulos" />

          <div v-if="listaTitulos.visiveis.value.length" class="lista-vozes">
            <button
              v-for="t in listaTitulos.visiveis.value"
              :key="t.chave"
              class="card-voz card-titulo"
              type="button"
              :title="`Ver os dubladores de ${t.titulo}`"
              @click="abrirObra(t)"
            >
              <img v-if="t.poster" class="card-titulo-poster" :src="imagem(t.poster, 'm')" :alt="`Pôster de ${t.titulo}`" loading="lazy" />
              <div v-else class="card-titulo-poster card-titulo-sem-poster" aria-hidden="true"></div>
              <div class="card-voz-info">
                <div class="card-voz-topo">
                  <span class="card-voz-nome">{{ t.titulo }}</span>
                  <span class="card-voz-qtd">{{ [t.ano, t.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</span>
                </div>
                <span class="card-voz-resumo">
                  {{ t.totalDubladores }} {{ t.totalDubladores === 1 ? 'dublador cadastrado' : 'dubladores cadastrados' }}
                </span>
              </div>
              <svg class="card-voz-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
          <p v-else class="vazio">
            {{ obras.length ? `Nenhum título encontrado${listaTitulos.busca.value ? ' para essa busca' : ' para este filtro'}.` : 'Nenhum título cadastrado para este estúdio ainda.' }}
          </p>

          <div v-if="listaTitulos.restantes.value > 0" class="carregar-mais-wrap">
            <button class="btn secondary radius-md medium carregar-mais" type="button" @click="listaTitulos.carregarMais()">
              Carregar mais ({{ listaTitulos.restantes.value }})
            </button>
          </div>
        </section>

        <!-- Dubladores que trabalharam no estúdio -->
        <section v-if="abaEstudio === 'dubladores'" class="painel filmografia-painel">
          <div class="filmografia-cabecalho">
            <div>
              <div class="section-kicker">Dubladores</div>
              <h2>{{ listaDubladores.filtrados.value.length }} {{ listaDubladores.filtrados.value.length === 1 ? 'dublador' : 'dubladores' }}</h2>
            </div>
          </div>

          <BuscaLista v-model="listaDubladores.busca.value" placeholder="Buscar por dublador ou título" rotulo="Buscar nos dubladores" />

          <div v-if="listaDubladores.visiveis.value.length" class="lista-vozes">
            <button
              v-for="d in listaDubladores.visiveis.value"
              :key="d.id || d.local"
              class="card-voz"
              type="button"
              :title="`Ver os títulos de ${d.nome} no estúdio`"
              @click="dubladorAberto = d"
            >
              <img v-if="fotoDe(d)" :src="imagem(fotoDe(d), 'm')" :alt="d.nome" loading="lazy" />
              <div v-else class="card-voz-sem-foto" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              </div>
              <div class="card-voz-info">
                <div class="card-voz-topo">
                  <span class="card-voz-nome">{{ d.nome }}</span>
                  <span class="card-voz-qtd">{{ d.obras.length }} {{ d.obras.length === 1 ? 'título' : 'títulos' }}</span>
                </div>
                <span class="card-voz-resumo">{{ resumoTitulos(d) }}</span>
              </div>
              <svg class="card-voz-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
          <p v-else class="vazio">Nenhum dublador encontrado para essa busca.</p>

          <div v-if="listaDubladores.restantes.value > 0" class="carregar-mais-wrap">
            <button class="btn secondary radius-md medium carregar-mais" type="button" @click="listaDubladores.carregarMais()">
              Carregar mais ({{ listaDubladores.restantes.value }})
            </button>
          </div>
        </section>

        <CreditoDublagem :url="estudo.fonte?.url || ''" />
      </main>

      <div v-if="descricaoAberta" class="modal-biografia" role="presentation" @click.self="fecharDescricao">
        <section class="modal-biografia-card" role="dialog" aria-modal="true" aria-labelledby="titulo-descricao">
          <header class="modal-biografia-header">
            <div>
              <span class="section-kicker">Sobre o estúdio</span>
              <h2 id="titulo-descricao">{{ estudo.nome }}</h2>
            </div>
            <button class="modal-biografia-fechar" type="button" aria-label="Fechar descrição" title="Fechar" @click="fecharDescricao">×</button>
          </header>
          <div class="modal-biografia-conteudo">
            <p>{{ estudo.descricao }}</p>
          </div>
        </section>
      </div>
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
      @fechar="editando = false"
      @salvar="salvarEdicao"
    />

    <ModalBase :aberto="Boolean(dubladorAberto)" :camada="250" rotulo="Títulos do dublador" @fechar="dubladorAberto = null">
      <template v-if="dubladorAberto">
        <div class="voz-modal-topo">
          <img v-if="fotoDe(dubladorAberto)" class="voz-foto" :src="imagem(fotoDe(dubladorAberto), 'm')" :alt="dubladorAberto.nome" />
          <div v-else class="voz-foto voz-foto-vazia" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </div>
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

<style scoped>
.estudio-page { min-height: 100vh; padding-bottom: 32px; }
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
.estudio-page .filmografia-cabecalho { flex-wrap: wrap; }
.estudio-page .filmografia-cabecalho > div:first-child { margin-right: auto; }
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

.estudio-page .sincronizar-discreto { margin-left: 6px; }
.estudio-page .sincronizar-discreto.ativo { border-color: rgba(217,138,120,.6); color: #d98a78; }
.estudio-page .sincronizar-discreto.ativo .icone-sincronizar { stroke: #d98a78; }
.estudio-page .icone-sincronizar { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.estudio-page .desativada-label { padding: 3px 9px; border-radius: 999px; border: 1px solid rgba(217,138,120,.5); color: #d98a78; font-family: var(--ui); font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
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
.card-titulo-sem-poster { display: block; }
.estudio-page .poster-estudio svg {
  width: 76px;
  height: 76px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.35;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.estudio-page .estudio-descricao {
  margin: 0 0 16px;
  max-width: 68ch;
  color: rgba(246,239,221,0.78);
  font-size: 12px;
  line-height: 1.7;
}
.estudio-page .estudio-meta-destaque {
  color: var(--cream);
  font-weight: 700;
}
.estudio-page .item-estudio-extra {
  margin-top: 4px;
  color: var(--muted);
  font-size: 11px;
}
.estudio-page .estudio-status { color: var(--teal); }
.estudio-page .estudio-status.encerrado { color: #d98a78; }
</style>
