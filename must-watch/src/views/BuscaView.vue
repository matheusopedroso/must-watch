<script setup>
import { useBuscaDubladoresStore } from '@/stores/buscaDubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { ref, computed, onMounted, onActivated, onBeforeUnmount } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useDebounceFn } from '@vueuse/core'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import {
  buscar,
  emAlta,
  buscarDiretores,
  buscarAtores,
  buscarPalavrasChave,
  obrasDaPalavraChave,
  buscarGeneros,
  obrasDoGenero,
  imagem,
} from '@/services/tmdb'
import { buscarPessoasLocaisFirebase } from '@/services/firebase'
import { plural } from '@/utils/midia'
import { useRecentesStore } from '@/stores/recentes'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const pessoasStore = usePessoasStore()

const FILTROS = [
  { id: 'todos', rotulo: 'Tudo' },
  { id: 'filme', rotulo: 'Filmes' },
  { id: 'serie', rotulo: 'Séries' },
  { id: 'diretor', rotulo: 'Diretores' },
  { id: 'ator', rotulo: 'Atores' },
  { id: 'dublador', rotulo: 'Dubladores' },
  { id: 'termo', rotulo: 'Termos' },
]

const texto = ref('')
const recentes = useRecentesStore()
const campoComFoco = ref(false)
const mostrarRecentes = computed(() => campoComFoco.value && !texto.value.trim()
  && (recentes.buscas.length > 0 || recentes.titulos.length > 0))
const ui = useUiStore()
// tocar numa busca recente: preenche o campo e busca na hora
function refazerBusca(termo) {
  texto.value = termo
  campoComFoco.value = false
  executar(termo)
}
const campo = ref(null)
const filtro = ref('todos')
const estado = ref('inicio')
const consulta = ref('')
const filmes = ref([])
const series = ref([])
const pagina = ref(1)
const totalPaginas = ref(1)
const total = ref(0)
const carregandoMais = ref(false)

const diretores = ref([])

const atores = ref([])
const dubladores = ref([]) // dubladores brasileiros (índice do app, sem consulta extra por busca)
const buscaDubladores = useBuscaDubladoresStore()

const termos = ref([])
const termoSelecionado = ref(null)
const obrasTermo = ref([])
const carregandoTermo = ref(false)

const emAltaLista = ref([])
const carregandoEmAlta = ref(false)

let token = 0
let controladorBusca = null

const filtroMidia = computed(() =>
  filtro.value === 'filme' || filtro.value === 'serie' ? filtro.value : null,
)
const filtrarMidias = (lista) =>
  filtroMidia.value ? lista.filter((m) => m.tipo === filtroMidia.value) : lista
const filmesVisiveis = computed(() => filtrarMidias(filmes.value))
const seriesVisiveis = computed(() => filtrarMidias(series.value))
const obrasTermoVisiveis = computed(() => filtrarMidias(obrasTermo.value))
const emAltaVisiveis = computed(() => filtrarMidias(emAltaLista.value).slice(0, 12))
const mostrarFilmes = computed(() => filtro.value === 'todos' || filtro.value === 'filme')
const mostrarSeries = computed(() => filtro.value === 'todos' || filtro.value === 'serie')
const mostrarAtores = computed(() => filtro.value === 'todos' || filtro.value === 'ator')
const mostrarDubladores = computed(() => filtro.value === 'todos' || filtro.value === 'dublador')
const mostrarDiretores = computed(() => filtro.value === 'todos' || filtro.value === 'diretor')
const mostrarTermos = computed(() => filtro.value === 'todos' || filtro.value === 'termo')
const mostraMaisMidias = computed(() => filtro.value === 'todos' || filtro.value === 'filme' || filtro.value === 'serie')

const subtitulo = computed(() => {
  if (estado.value === 'buscando') return 'buscando…'
  if (estado.value !== 'pronto') return 'filmes, séries, dubladores, atores, diretores ou termos'
  const partes = []
  if (filmesVisiveis.value.length) partes.push(plural(filmesVisiveis.value.length, 'filme', 'filmes'))
  if (seriesVisiveis.value.length) partes.push(plural(seriesVisiveis.value.length, 'série', 'séries'))
  if (dubladores.value.length) partes.push(plural(dubladores.value.length, 'dublador', 'dubladores'))
  if (atores.value.length) partes.push(plural(atores.value.length, 'ator', 'atores'))
  if (diretores.value.length) partes.push(plural(diretores.value.length, 'diretor', 'diretores'))
  if (termos.value.length) partes.push(plural(termos.value.length, 'termo', 'termos'))
  return partes.join(' · ') || 'nenhum resultado'
})

const tipoSelecionadoSemResultado = computed(() => {
  if (filtro.value === 'filme') return !filmesVisiveis.value.length
  if (filtro.value === 'serie') return !seriesVisiveis.value.length
  if (filtro.value === 'ator') return !atores.value.length
  if (filtro.value === 'dublador') return !dubladores.value.length
  if (filtro.value === 'diretor') return !diretores.value.length
  if (filtro.value === 'termo') return !termos.value.length
  return false
})

const nadaEncontrado = computed(
  () =>
    estado.value === 'pronto' &&
    (tipoSelecionadoSemResultado.value || (
      filtro.value === 'todos' &&
      !filmes.value.length &&
      !series.value.length &&
      !diretores.value.length &&
      !atores.value.length &&
      !dubladores.value.length &&
      !termos.value.length
    )),
)

async function carregarEmAlta() {
  if (emAltaLista.value.length || carregandoEmAlta.value) return
  carregandoEmAlta.value = true
  try {
    emAltaLista.value = await emAlta('todos')
  } catch {
    /* sem "em alta": a tela mostra só o campo */
  } finally {
    carregandoEmAlta.value = false
  }
}

function cancelarBuscaAtual() {
  controladorBusca?.abort()
  controladorBusca = null
}

async function executar(q) {
  executarComAtraso.cancel()
  cancelarBuscaAtual()
  const meu = ++token
  const controlador = new AbortController()
  controladorBusca = controlador
  estado.value = 'buscando'
  try {
    const [res, dirs, atoresEncontrados, atoresLocais, keywordsEncontradas, dubladoresEncontrados] = await Promise.all([
      buscar(q, 1, { signal: controlador.signal }),
      buscarDiretores(q, { signal: controlador.signal }),
      buscarAtores(q, { signal: controlador.signal }),
      buscarPessoasLocaisFirebase(q, 8),
      buscarPalavrasChave(q, { signal: controlador.signal }),
      buscaDubladores.buscar(q).catch(() => []),
    ])
    if (meu !== token) return

    filmes.value = res.midias.filter((m) => m.tipo === 'filme')
    series.value = res.midias.filter((m) => m.tipo === 'serie')
    pagina.value = 1
    totalPaginas.value = res.totalPaginas
    total.value = res.total
    consulta.value = q

    diretores.value = dirs
    atores.value = [...atoresEncontrados, ...atoresLocais]
    dubladores.value = dubladoresEncontrados
    if (dubladoresEncontrados.length) pessoasStore.carregarVarios(dubladoresEncontrados.map((d) => d.id))
    // guarda a busca nos recentes só se trouxe algo
    if (res.midias.length || atores.value.length || dubladores.value.length || dirs.length) recentes.lembrarBusca(q)
    termos.value = [
      ...buscarGeneros(q),
      ...keywordsEncontradas.map((k) => ({ ...k, tipo: 'keyword' })),
    ]

    termoSelecionado.value = null
    obrasTermo.value = []
    estado.value = 'pronto'
  } catch (err) {
    if (err?.name === 'AbortError') return
    if (meu === token) estado.value = 'erro'
  } finally {
    if (controladorBusca === controlador) controladorBusca = null
  }
}

const executarComAtraso = useDebounceFn(executar, 380)

function aoDigitar() {
  const q = texto.value.trim()
  executarComAtraso.cancel()
  cancelarBuscaAtual()
  token++
  if (!q || q.length < 2) {
    estado.value = 'inicio'
    return
  }
  executarComAtraso(q)
}

function buscarAgora() {
  const q = texto.value.trim()
  executarComAtraso.cancel()
  if (!q) cancelarBuscaAtual()
  else executar(q)
  campo.value?.blur()
}

function limpar() {
  executarComAtraso.cancel()
  cancelarBuscaAtual()
  token++
  texto.value = ''
  filtro.value = 'todos'
  estado.value = 'inicio'
  filmes.value = []
  series.value = []
  diretores.value = []
  atores.value = []
  dubladores.value = []
  termos.value = []
  termoSelecionado.value = null
  campo.value?.focus()
}

async function carregarMais() {
  carregandoMais.value = true
  const meu = token
  try {
    const res = await buscar(consulta.value, pagina.value + 1, { signal: controladorBusca?.signal })
    if (meu !== token) return
    const chavesFilme = new Set(filmes.value.map((m) => m.chave))
    const chavesSerie = new Set(series.value.map((m) => m.chave))
    filmes.value = [
      ...filmes.value,
      ...res.midias.filter((m) => m.tipo === 'filme' && !chavesFilme.has(m.chave)),
    ]
    series.value = [
      ...series.value,
      ...res.midias.filter((m) => m.tipo === 'serie' && !chavesSerie.has(m.chave)),
    ]
    pagina.value++
  } catch {
    /* o botão continua lá para tentar de novo */
  } finally {
    carregandoMais.value = false
  }
}

// Diretor abre a tela dele (trabalhos, biografia…), como o ator abre a página de ator
function selecionarDiretor(diretor) {
  if (!diretor?.id) return
  router.push(`/diretor/${diretor.id}`)
}

function selecionarAtor(ator) {
  const pessoaId = ator?.local || ator?.id
  if (!pessoaId) return
  router.push({ name: 'ator', params: { id: String(pessoaId) } })
}

async function selecionarTermo(termo) {
  termoSelecionado.value = termo
  carregandoTermo.value = true
  try {
    obrasTermo.value = termo.tipo === 'genero'
      ? await obrasDoGenero(termo.id)
      : await obrasDaPalavraChave(termo.id)
  } catch {
    obrasTermo.value = []
  } finally {
    carregandoTermo.value = false
  }
}

function focarSeVazio() {
  if (!texto.value) setTimeout(() => campo.value?.focus(), 150)
}

onMounted(() => {
  carregarEmAlta()
  focarSeVazio()
})
onActivated(focarSeVazio)
onBeforeUnmount(() => {
  executarComAtraso.cancel()
  cancelarBuscaAtual()
})
</script>

<template>
  <CabecalhoTela titulo="Buscar" :subtitulo="subtitulo" />

  <div class="barra">
    <form class="campo-wrap" role="search" @submit.prevent="buscarAgora">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        id="campo-busca"
        ref="campo"
        v-model="texto"
        class="campo"
        type="search"
        placeholder="Filme, série, ator, diretor ou palavra-chave…"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="search"
        aria-label="Buscar filme, série, ator, diretor ou palavra-chave"
        @input="aoDigitar"
        @focus="campoComFoco = true"
        @blur="campoComFoco = false"
      />
      <button v-if="texto" type="button" class="limpar" aria-label="Limpar busca" @click="limpar">
        ×
      </button>

      <!-- recentes: lista que abre abaixo do campo (com foco e campo vazio) -->
      <div v-if="mostrarRecentes" class="recentes" role="listbox" aria-label="Recentes" @mousedown.prevent>
        <div class="recentes-topo">
          <span>Recentes</span>
          <button type="button" class="recentes-limpar" @click="recentes.limpar()">Limpar</button>
        </div>
        <div v-for="b in recentes.buscas" :key="`b-${b}`" class="recente">
          <button type="button" class="recente-acao" @click="refazerBusca(b)">
            <svg class="recente-icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2" /><circle cx="12" cy="12" r="8" /></svg>
            <span class="recente-texto">{{ b }}</span>
          </button>
          <button type="button" class="recente-tirar" :aria-label="`Tirar “${b}” dos recentes`" @click="recentes.esquecerBusca(b)">×</button>
        </div>
        <button v-for="t in recentes.titulos.slice(0, 5)" :key="`t-${t.chave}`" v-pre-carregar="t" type="button" class="recente recente-acao" @click="ui.abrirDetalhes(t)">
          <img v-if="t.poster" class="recente-poster" :src="imagem(t.poster, 'p')" alt="" loading="lazy" />
          <span v-else class="recente-poster" aria-hidden="true"></span>
          <span class="recente-texto">{{ t.titulo }}<small v-if="t.ano"> · {{ t.ano }}</small></span>
        </button>
      </div>
    </form>
    <div class="filtros">
      <button
        v-for="f in FILTROS"
        :key="f.id"
        class="chip"
        :class="{ ativo: filtro === f.id }"
        @click="filtro = f.id"
      >
        {{ f.rotulo }}
      </button>
    </div>
  </div>

  <template v-if="estado === 'inicio'">
    <nav class="atalhos" aria-label="Atalhos da dublagem">
    <RouterLink class="atalho" :to="{ name: 'estudios' }">
      <span class="atalho-icone" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M4 20h16" /><path d="M6 20V10l6-5 6 5v10" /><path d="M10 20v-5h4v5" /></svg>
      </span>
      <span class="atalho-texto">
        <strong>Estúdios de dublagem</strong>
        <small>Os estúdios, seus títulos e dubladores</small>
      </span>
      <svg class="atalho-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
    </RouterLink>
    <RouterLink class="atalho" :to="{ name: 'dubladores' }">
      <span class="atalho-icone" aria-hidden="true">
        <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>
      </span>
      <span class="atalho-texto">
        <strong>Dubladores</strong>
        <small>As vozes e os títulos que dublaram</small>
      </span>
      <svg class="atalho-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
    </RouterLink>
    </nav>
    <p class="secao">Em alta esta semana</p>
    <GradeMidias formato-fixo="poster" :midias="emAltaVisiveis" :esqueletos="carregandoEmAlta ? 4 : 0" />
  </template>

  <GradeMidias v-else-if="estado === 'buscando'" :esqueletos="4" />

  <div v-else-if="estado === 'erro'" class="estado">
    <h2>Não deu para buscar</h2>
    <p>Verifique sua conexão e tente de novo.</p>
  </div>

  <div v-else-if="nadaEncontrado" class="estado">
    <h2>Nada encontrado</h2>
    <p>Confira a grafia ou tente pelo título original, nome de ator/diretor ou um termo.</p>
  </div>

  <template v-else>
    <section v-if="mostrarFilmes && filmesVisiveis.length" class="resultado-grupo">
      <p class="secao">Filmes</p>
      <GradeMidias formato-fixo="poster" :midias="filmesVisiveis" />
    </section>

    <section v-if="mostrarSeries && seriesVisiveis.length" class="resultado-grupo">
      <p class="secao">Séries</p>
      <GradeMidias formato-fixo="poster" :midias="seriesVisiveis" />
    </section>

    <!-- dubladores brasileiros: abre a página com todos os trabalhos de dublagem -->
    <section v-if="mostrarDubladores && dubladores.length" class="entidades">
      <p class="secao">Dubladores</p>
      <div class="entidades-lista">
        <button
          v-for="d in dubladores"
          :key="`dub-${d.id}`"
          class="entidade"
          type="button"
          @click="router.push({ name: 'ator', params: { id: d.id }, query: { aba: 'dublados' } })"
        >
          <span class="entidade-foto">
            <img v-if="pessoasStore.fotoFinal(d.id, d.foto)" :src="imagem(pessoasStore.fotoFinal(d.id, d.foto), 'p')" alt="" />
            <span v-else>🎙️</span>
          </span>
          <span class="entidade-texto">
            <strong>{{ d.nome }}</strong>
            <small>{{ [plural(d.obras || 0, 'título dublado', 'títulos dublados'), d.estudio].filter(Boolean).join(' · ') }}</small>
          </span>
        </button>
      </div>
    </section>

    <section v-if="mostrarAtores && atores.length" class="entidades">
      <p class="secao">Atores</p>
      <div class="entidades-lista">
        <button
          v-for="ator in atores"
          :key="ator.local || `tmdb-${ator.id}`"
          class="entidade"
          type="button"
          @click="selecionarAtor(ator)"
        >
          <span class="entidade-foto">
            <img v-if="ator.foto" :src="imagem(ator.foto, 'p')" alt="" />
            <span v-else>🎭</span>
          </span>
          <span class="entidade-texto">
            <strong>{{ ator.nome }}</strong>
            <small>{{ ator.local ? 'Pessoa do app · sem TMDB' : 'Ver perfil e trabalhos' }}</small>
          </span>
        </button>
      </div>
    </section>

    <section v-if="mostrarDiretores && diretores.length" class="entidades">
      <p class="secao">Diretores</p>
      <div class="entidades-lista">
        <button
          v-for="diretor in diretores"
          :key="diretor.id"
          class="entidade"
          type="button"
          @click="selecionarDiretor(diretor)"
        >
          <span class="entidade-foto">
            <img v-if="diretor.foto" :src="imagem(diretor.foto, 'p')" alt="" />
            <span v-else>🎬</span>
          </span>
          <span class="entidade-texto">
            <strong>{{ diretor.nome }}</strong>
            <small>Ver página</small>
          </span>
        </button>
      </div>
    </section>

    <section v-if="mostrarTermos && termos.length" class="entidades">
      <p class="secao">Termos</p>
      <div class="termos-lista">
        <button
          v-for="termo in termos"
          :key="`${termo.tipo}-${termo.id}`"
          class="termo-chip"
          :class="{ selecionada: termoSelecionado?.tipo === termo.tipo && termoSelecionado?.id === termo.id }"
          type="button"
          @click="selecionarTermo(termo)"
        >
          <span>{{ termo.nome }}</span>
          <small>{{ termo.tipo === 'genero' ? 'gênero' : 'palavra-chave' }}</small>
        </button>
      </div>
    </section>

    <section v-if="mostrarTermos && termoSelecionado" class="resultado-especial">
      <p class="secao">Títulos de {{ termoSelecionado.nome }}</p>
      <GradeMidias v-if="!carregandoTermo && obrasTermoVisiveis.length" formato-fixo="poster" :midias="obrasTermoVisiveis" />
      <GradeMidias v-else-if="carregandoTermo" :esqueletos="4" />
      <p v-else class="aviso-filtro">Nenhum título desse tipo para este termo.</p>
    </section>

    <section
      v-if="(filtro === 'todos' || filtro === 'filme' || filtro === 'serie') && !filmesVisiveis.length && !seriesVisiveis.length"
      class="aviso-filtro"
    >
      <p>Não há filmes ou séries para o filtro selecionado.</p>
    </section>

    <div v-if="mostraMaisMidias && pagina < totalPaginas" class="mais">
      <button class="btn contorno radius-md smaller" :disabled="carregandoMais" @click="carregarMais">
        {{ carregandoMais ? 'Carregando…' : 'Carregar mais' }}
      </button>
    </div>
  </template>
</template>

<style scoped>
.barra {
  position: sticky;
  top: var(--nav-stack-offset);
  z-index: 40;
  padding: 8px 16px 16px;
  background: linear-gradient(to bottom, var(--ink) 75%, rgba(20, 16, 10, 0));
  transition: top 220ms ease;
}
.campo-wrap {
  position: relative;
  max-width: 620px;
  margin: 0 auto;
}
.campo-wrap svg {
  position: absolute;
  left: 17px;
  top: 50%;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  stroke: var(--muted);
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}
.campo {
  width: 100%;
  background: rgba(244, 237, 224, 0.06);
  border: 1px solid rgba(244, 237, 224, 0.16);
  border-radius: 999px;
  padding: 16px 48px;
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}
.campo::placeholder {
  color: rgba(167, 154, 131, 0.65);
}
.campo::-webkit-search-cancel-button {
  display: none;
}
.limpar {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 0;
  background: rgba(244, 237, 224, 0.1);
  color: var(--cream);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.filtros {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 16px;
  flex-wrap: wrap;
}
.atalhos {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 8px;
  width: min(1040px, calc(100% - 32px)); margin: 8px auto 24px;
}
.atalho {
  display: flex; align-items: center; gap: 16px; min-width: 0;
  padding: 16px 16px; border-radius: 16px; text-decoration: none; color: var(--cream);
  background: linear-gradient(90deg, rgba(var(--gold-rgb), 0.1), rgba(var(--gold-rgb), 0.02));
  border: 1px solid rgba(var(--gold-rgb), 0.24);
}
.atalho:hover, .atalho:focus-visible { border-color: rgba(var(--gold-rgb), 0.6); outline: none; }
.atalho-icone { width: 40px; height: 40px; flex: 0 0 auto; display: grid; place-items: center; border-radius: 12px; background: rgba(var(--gold-rgb), 0.14); }
.atalho-icone svg, .atalho-seta { width: 18px; height: 18px; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.atalho-texto { flex: 1; min-width: 0; display: grid; gap: 4px; }
.atalho-texto strong { font-family: var(--ui); font-size: 14px; }
.atalho-texto small { color: var(--muted); font-size: 12px; }
.secao {
  font-size: 10.5px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  text-align: center;
  margin: 8px 0 16px;
}
.resultado-grupo,
.entidades,
.resultado-especial {
  margin-bottom: 32px;
}
.entidades-lista,
.termos-lista {
  max-width: 820px;
  margin: 0 auto;
  padding: 0 16px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}
.entidade {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 14px;
  background: rgba(244, 237, 224, 0.035);
  color: var(--cream);
  text-align: left;
  cursor: pointer;
}
.entidade:hover,
.entidade.selecionada,
.termo-chip:hover,
.termo-chip.selecionada {
  border-color: rgba(var(--gold-rgb), 0.55);
  background: rgba(var(--gold-rgb), 0.08);
}
.entidade-foto {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  overflow: hidden;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  background: var(--ink-2);
  font-size: 18px;
}
.entidade-foto img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.entidade-texto {
  min-width: 0;
  display: grid;
  gap: 4px;
}
.entidade-texto strong {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
}
.entidade-texto small,
.termo-chip small {
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.termo-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 16px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.035);
  color: var(--cream);
  cursor: pointer;
  text-align: left;
}
.termo-chip > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.aviso-filtro {
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  margin: 0 24px;
}
.mais {
  text-align: center;
  margin-top: 32px;
}
.mais .btn:disabled {
  opacity: 0.55;
  pointer-events: none;
}
@media (max-width: 560px) {
  .filtros {
    justify-content: flex-start;
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 0 4px 4px;
  }

  .filtros::-webkit-scrollbar {
    display: none;
  }

  .filtros .chip {
    flex: 0 0 auto;
  }

  .entidades-lista,
  .termos-lista {
    grid-template-columns: 1fr;
  }
}
/* os ícones da lista não seguem o posicionamento da lupa do campo (.campo-wrap svg) */
.campo-wrap .recentes svg { position: static; transform: none; }
.recentes {
  position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 30; padding: 8px;
  border-radius: 18px; border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(26, 20, 13, 0.97); backdrop-filter: blur(14px); box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5);
}
.recentes-topo { display: flex; justify-content: space-between; align-items: center; padding: 8px 8px 4px; color: var(--muted); font-family: var(--ui); font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.recentes-limpar { border: 0; background: none; color: var(--muted); cursor: pointer; font: inherit; letter-spacing: 0.06em; }
.recentes-limpar:hover { color: var(--gold); }
.recente { display: flex; align-items: center; border-radius: 12px; }
.recente:hover, .recente:focus-within { background: rgba(244, 237, 224, 0.06); }
.recente-acao {
  flex: 1; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px 8px; border: 0; border-radius: 12px;
  background: none; color: var(--cream); cursor: pointer; font-family: var(--ui); font-size: 14px; text-align: left;
}
/* títulos recentes são o próprio botão (não ficam dentro de .recente): largura inteira */
.recentes > .recente-acao { width: 100%; }
.recente-icone { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; }
.recente-poster { width: 24px; height: 36px; flex: 0 0 auto; border-radius: 4px; object-fit: cover; background: var(--ink-2); }
.recente-texto { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.recente-texto small { color: var(--muted); }
.recente-tirar { width: 36px; height: 36px; border: 0; background: none; color: var(--muted); cursor: pointer; font-size: 18px; }
.recente-tirar:hover { color: var(--cream); }
</style>
