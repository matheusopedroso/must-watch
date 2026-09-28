<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useHistoricoStore } from '@/stores/historico'
import { useContinuarStore } from '@/stores/continuar'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import ModalBase from './ModalBase.vue'
import { episodiosDaTemporada, imagem, resumoSerie, temChave, tmdb } from '@/services/tmdb'

const MAX_ITENS = 30
const router = useRouter()
const historico = useHistoricoStore()
const continuarStore = useContinuarStore()
const ui = useUiStore()
const conta = useContaStore()

const itens = ref([])
const token = ref(0)
const trilhoRef = ref(null)
const podeVoltar = ref(false)
const podeAvancar = ref(false)

const temHistorico = computed(() =>
  (historico.itens?.length || 0) > 0 || Object.keys(historico.episodiosVistos || {}).length > 0,
)

// Se já existe histórico no localStorage, o skeleton aparece desde o primeiro
// render, sem deixar a seção entrar vazia e o conteúdo surgir de repente.
const carregando = ref(temHistorico.value)

// Maior data entre Trakt (`ultimaAssistidaEm`) e app (`quando`). Com "||", um
// título marcado hoje pelo app continuava com a data antiga do Trakt.
function carimboItem(item) {
  return (
    Math.max(Number(item?.ultimaAssistidaEm || 0), Number(item?.quando || 0)) ||
    Number(item?.adicionado || 0) ||
    Number(item?.atualizadoEm || 0)
  )
}

/*
  Imagem dos filmes importados do Trakt.
  Antes usava `detalhes()`, que faz várias chamadas por filme (elenco, onde
  assistir, OMDb...). Com dezenas de filmes em paralelo, o TMDB/OMDb recusam
  parte delas e esses filmes ficavam "sem imagem". Aqui é 1 chamada leve por
  filme, no máximo 4 ao mesmo tempo, com cache e uma nova tentativa.
*/
const filmesCache = new Map()

async function resumoFilme(id) {
  if (filmesCache.has(id)) return filmesCache.get(id)
  let d
  try {
    d = await tmdb(`movie/${id}`)
  } catch {
    await new Promise((r) => setTimeout(r, 800))
    d = await tmdb(`movie/${id}`)
  }
  const resumo = {
    titulo: d.title || d.original_title || null,
    poster: d.poster_path || null,
    fundo: d.backdrop_path || null,
  }
  filmesCache.set(id, resumo)
  return resumo
}

async function emLotes(lista, tamanho, fn) {
  const resultado = []
  for (let i = 0; i < lista.length; i += tamanho) {
    resultado.push(...(await Promise.all(lista.slice(i, i + tamanho).map(fn))))
  }
  return resultado
}

function agruparEpisodios() {
  const grupos = new Map()

  for (const [chave, valor] of Object.entries(historico.episodiosVistos || {})) {
    const match = /^serie:(\d+):s(\d+)e(\d+)$/.exec(chave)
    if (!match) continue

    const serieChave = `serie:${match[1]}`
    const registro = grupos.get(serieChave) || {
      serieChave,
      id: Number(match[1]),
      episodios: [],
    }

    registro.episodios.push({
      temporada: Number(match[2]),
      episodio: Number(match[3]),
      quando: typeof valor === 'number' ? valor : Number(valor?.quando || 0),
    })
    grupos.set(serieChave, registro)
  }

  return grupos
}

function maiorProgresso(episodios) {
  return episodios.reduce((maior, atual) => {
    if (!maior) return atual
    if (atual.temporada > maior.temporada) return atual
    if (atual.temporada === maior.temporada && atual.episodio > maior.episodio) return atual
    return maior
  }, null)
}

function proximoCandidato(serie, ultimo) {
  const temporadas = (serie.seasons || [])
    .filter((s) => Number(s.season_number) > 0 && Number(s.episode_count) > 0)
    .sort((a, b) => a.season_number - b.season_number)

  const temporadaAtual = temporadas.find((s) => s.season_number === ultimo.temporada)
  if (temporadaAtual && ultimo.episodio < temporadaAtual.episode_count) {
    return { temporada: ultimo.temporada, episodio: ultimo.episodio + 1 }
  }

  const proximaTemporada = temporadas.find((s) => s.season_number > ultimo.temporada)
  if (proximaTemporada) {
    return { temporada: proximaTemporada.season_number, episodio: 1 }
  }

  return null
}

function formatarDuracao(minutos) {
  const minutosNumero = Number(minutos || 0)
  if (!minutosNumero) return ''
  const horas = Math.floor(minutosNumero / 60)
  const minutosRestantes = minutosNumero % 60
  if (!horas) return `${minutosRestantes} min`
  return `${horas} h${minutosRestantes ? ` ${minutosRestantes} min` : ''}`
}

async function resolverSerie(grupo) {
  const serie = await resumoSerie(grupo.id)
  if (!serie) return null

  const ultimo = maiorProgresso(grupo.episodios)
  if (!ultimo) return null

  const candidato = proximoCandidato(serie, ultimo)
  if (!candidato) return null

  const episodios = await episodiosDaTemporada(grupo.id, candidato.temporada)
  const episodio = episodios.find((e) => e.numero === candidato.episodio)
  if (!episodio) return null

  // Momento do último episódio ASSISTIDO (e não do episódio mais avançado),
  // comparado com a data da série no histórico (Trakt ou app)
  const registroHistorico = (historico.itens || []).find((item) => item?.chave === grupo.serieChave)
  const ultimoEpisodioVisto = Math.max(...grupo.episodios.map((e) => Number(e.quando || 0)))
  const quando = Math.max(ultimoEpisodioVisto, registroHistorico ? carimboItem(registroHistorico) : 0)

  return {
    chave: grupo.serieChave,
    id: grupo.id,
    tipo: 'serie',
    titulo: serie.name,
    imagem: episodio.imagem || serie.backdrop_path || serie.poster_path || null,
    etiqueta: `T${candidato.temporada} · E${candidato.episodio}`,
    detalhe: episodio.nome || 'Próximo episódio',
    duracao: formatarDuracao(episodio.duracao),
    quando,
    temporada: candidato.temporada,
    episodio: candidato.episodio,
    poster: serie.poster_path || null,
    // episódio ainda não lançado (você está em dia): mostra a data de estreia no card
    estreia: dataFutura(episodio.data),
  }
}

/* "03/10" se a data ainda não chegou; senão, nada */
function dataFutura(iso) {
  if (!iso) return null
  const [a, m, d] = String(iso).split('-').map(Number)
  const data = new Date(a, m - 1, d)
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  if (data <= hoje) return null
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

async function resolverFilmesESeriesManuais(gruposComEpisodios) {
  const chavesComEpisodios = new Set(gruposComEpisodios.keys())
  const candidatos = (historico.itens || [])
    .filter((item) => item?.tipo === 'filme' || item?.tipo === 'serie')
    .filter((item) => !chavesComEpisodios.has(item.chave))
    .map((item) => ({
      chave: item.chave,
      id: Number(item.id),
      tipo: item.tipo,
      titulo: item.titulo,
      imagem: item.poster || item.fundo || null,
      etiqueta: item.tipo === 'filme' ? 'Filme' : 'Série',
      detalhe: item.ano ? String(item.ano) : item.tipo === 'filme' ? 'Filme' : 'Série',
      duracao: '',
      quando: carimboItem(item),
      temporada: null,
      episodio: null,
      poster: item.poster || null,
    }))

  // Registros importados do Trakt não têm caminho de imagem. Resolve o pôster
  // pelo TMDB usando o ID já armazenado, mas não deixa uma falha de imagem
  // impedir a renderização do restante do carrossel.
  return candidatos
}

/* Depois de ordenar e cortar, busca a imagem só dos filmes que vão aparecer */
function completarImagens(lista) {
  return emLotes(lista, 4, async (item) => {
    if (item.imagem || item.tipo !== 'filme' || !item.id) return item
    try {
      const filme = await resumoFilme(item.id)
      return {
        ...item,
        titulo: item.titulo || filme.titulo,
        imagem: filme.poster || filme.fundo || null,
        poster: filme.poster || null,
      }
    } catch (erro) {
      console.warn('[Must Watch] Sem imagem para o filme', item.id, erro)
      return item
    }
  })
}

async function carregar() {
  const meu = ++token.value
  if (!temChave() || !temHistorico.value) {
    itens.value = []
    carregando.value = false
    return
  }

  carregando.value = true

  try {
    const gruposComEpisodios = agruparEpisodios()
    const grupos = [...gruposComEpisodios.values()]
      .sort((a, b) => {
        const aa = Math.max(...a.episodios.map((e) => Number(e.quando || 0)))
        const bb = Math.max(...b.episodios.map((e) => Number(e.quando || 0)))
        return bb - aa
      })

    // Uma série com erro na API não derruba o carrossel inteiro
    const series = await Promise.all(grupos.map((g) => resolverSerie(g).catch(() => null)))
    const manuais = await resolverFilmesESeriesManuais(gruposComEpisodios)

    // Uma única fila global para filmes e séries. O relógio de visualização
    // vem do Trakt/Firebase (`ultimaAssistidaEm`) e não da ordem de chegada
    // das requisições ao TMDB. Assim um filme pode aparecer entre duas séries
    // exatamente conforme a ordem real do histórico.
    const combinados = [...series.filter(Boolean), ...manuais]
      .filter((item) => !continuarStore.estaOculto(item.chave, item.quando))
      .sort((a, b) => {
        const delta = Number(b.quando || 0) - Number(a.quando || 0)
        if (delta !== 0) return delta
        return String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR')
      })
      .slice(0, MAX_ITENS)

    const comImagens = await completarImagens(combinados)

    if (meu !== token.value) return
    itens.value = comImagens
  } catch (erro) {
    console.error('[Must Watch] Falha ao carregar Continuar assistindo:', erro)
    if (meu === token.value) itens.value = []
  } finally {
    if (meu === token.value) carregando.value = false
  }
}

function continuar(item) {
  if (item.tipo === 'serie') {
    router.push({
      name: 'detalhes',
      params: { tipo: 'serie', id: item.id },
      query: { temporada: String(item.temporada), episodio: String(item.episodio) },
    })
    return
  }

  router.push({
    name: 'detalhes',
    params: { tipo: 'filme', id: item.id },
  })
}

/* ── ações do card ── */
const itemMenu = ref(null) // card com o menu "⋮" aberto

/* marca o episódio do card como visto: o card passa para o episódio seguinte */
function marcarVisto(item) {
  if (!conta.conectadoGoogle.value) {
    ui.exigirLogin('visto', () => marcarVisto(item))
    return
  }
  if (item.tipo !== 'serie' || !item.temporada || item.estreia) return
  historico.marcarEpisodio(item.chave, item.temporada, item.episodio, {
    chave: item.chave,
    tipo: 'serie',
    id: item.id,
    titulo: item.titulo,
    poster: item.poster,
  })
  ui.avisar(`${item.etiqueta} marcado como visto ✓`)
  itemMenu.value = null
}

function remover(item) {
  continuarStore.ocultar(item.chave)
  ui.avisar(`“${item.titulo}” saiu do Continuar assistindo`)
  itemMenu.value = null
}

/* página "Onde assistir" do TMDB: lista os streamings com link direto para o título */
const linkOndeAssistir = (item) =>
  `https://www.themoviedb.org/${item.tipo === 'serie' ? 'tv' : 'movie'}/${item.id}/watch?locale=BR`

function atualizarNavegacao() {
  const el = trilhoRef.value
  if (!el) {
    podeVoltar.value = false
    podeAvancar.value = false
    return
  }

  const limite = Math.max(0, el.scrollWidth - el.clientWidth)
  podeVoltar.value = el.scrollLeft > 4
  podeAvancar.value = el.scrollLeft < limite - 4
}

function rolarCarrossel(direcao = 1) {
  const el = trilhoRef.value
  if (!el) return

  const passo = el.clientWidth
  el.scrollBy({
    left: direcao * passo,
    behavior: 'smooth',
  })

  window.setTimeout(atualizarNavegacao, 320)
}

watch(
  [() => historico.itens, () => historico.episodiosVistos, () => continuarStore.ocultos],
  () => carregar(),
  { deep: true, immediate: true },
)

watch(
  () => itens.value.length,
  () => nextTick(atualizarNavegacao),
  { immediate: true },
)

window.addEventListener('resize', atualizarNavegacao, { passive: true })

onBeforeUnmount(() => {
  window.removeEventListener('resize', atualizarNavegacao)
})
</script>

<template>
  <section
    v-if="temHistorico"
    class="continuar"
    aria-labelledby="continuar-titulo"
  >
    <div class="cabecalho-continuar">
      <span class="cabecalho-esquerda">
        <span class="icone-play" aria-hidden="true">▶</span>
        <span id="continuar-titulo">Continuar Assistindo</span>
      </span>
      <span class="cabecalho-navegacao">
        <button
          class="cabecalho-seta"
          type="button"
          aria-label="Voltar títulos de continuar assistindo"
          :disabled="!podeVoltar"
          @click="rolarCarrossel(-1)"
        >‹</button>
        <button
          class="cabecalho-seta"
          type="button"
          aria-label="Avançar títulos de continuar assistindo"
          :disabled="!podeAvancar"
          @click="rolarCarrossel(1)"
        >›</button>
      </span>
    </div>

    <div
      ref="trilhoRef"
      class="continuar-trilho"
      aria-label="Filmes e séries para continuar assistindo"
      @scroll.passive="atualizarNavegacao"
    >
      <template v-if="carregando && !itens.length">
        <div v-for="n in 3" :key="n" class="continuar-item esqueleto-item" aria-hidden="true">
          <div class="esqueleto imagem-esqueleto"></div>
          <div class="esqueleto linha-titulo"></div>
          <div class="esqueleto linha-meta"></div>
        </div>
      </template>

      <article
        v-for="item in itens"
        v-else
        :key="`${item.chave}-${item.temporada || 0}-${item.episodio || 0}`"
        class="continuar-item"
        @click="continuar(item)"
      >
        <button
          class="continuar-capa"
          type="button"
          :aria-label="`Abrir ${item.titulo}`"
          @click.stop="continuar(item)"
        >
          <img
            v-if="item.imagem"
            :src="imagem(item.imagem, 'g')"
            :alt="`Imagem de ${item.titulo}`"
            loading="lazy"
          />
          <div v-else class="capa-vazia">sem imagem</div>

          <span v-if="item.estreia" class="capa-estreia">Próximo: {{ item.estreia }}</span>

          <span v-if="item.duracao || item.etiqueta" class="capa-faixa">
            <span v-if="item.duracao">{{ item.duracao }}</span>
            <span v-else>{{ item.etiqueta }}</span>
          </span>
        </button>
        <button
          class="menu-pontos"
          type="button"
          :aria-label="`Opções de ${item.titulo}`"
          @click.stop="itemMenu = item"
        >
          ⋮
        </button>

        <div class="continuar-titulo-linha">
          <h3 :title="item.titulo">{{ item.titulo }}</h3>
          <button
            v-if="item.tipo === 'serie' && item.temporada && !item.estreia"
            class="check-continuar"
            type="button"
            :aria-label="`Marcar ${item.etiqueta} como visto`"
            :title="`Marcar ${item.etiqueta} como visto`"
            @click.stop="marcarVisto(item)"
          >
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M5 12.5 9.2 17 19 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>

        <p class="continuar-meta">
          {{ item.etiqueta }}
          <span v-if="item.detalhe" class="ponto">·</span>
          {{ item.detalhe }}
        </p>
      </article>
    </div>
  </section>

  <!-- menu "⋮" do card -->
  <ModalBase :aberto="Boolean(itemMenu)" :camada="260" rotulo="Opções" @fechar="itemMenu = null">
    <template v-if="itemMenu">
      <p class="acoes-titulo">{{ itemMenu.titulo }}</p>
      <p v-if="itemMenu.tipo === 'serie' && itemMenu.temporada" class="acoes-sub">{{ itemMenu.etiqueta }} · {{ itemMenu.detalhe }}</p>
      <div class="acoes-lista">
        <button
          v-if="itemMenu.tipo === 'serie' && itemMenu.temporada && !itemMenu.estreia"
          class="acao"
          @click="marcarVisto(itemMenu)"
        >
          <span class="acao-icone">✓</span>
          <span>Marcar {{ itemMenu.etiqueta }} como visto<small>O card passa para o próximo episódio</small></span>
        </button>
        <a class="acao" :href="linkOndeAssistir(itemMenu)" target="_blank" rel="noopener" @click="itemMenu = null">
          <span class="acao-icone">▶</span>
          <span>Onde assistir<small>Abre a lista de streamings do TMDB</small></span>
        </a>
        <button class="acao acao-perigo" @click="remover(itemMenu)">
          <span class="acao-icone">✕</span>
          <span>Remover do Continuar assistindo<small>Volta se você assistir algo novo dele</small></span>
        </button>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
.continuar {
  width: 100%;
  max-width: 1072px;
margin: 0 auto 32px;
padding: 0 16px;
  /* Reserva o espaço da seção antes das respostas do TMDB chegarem.
     Assim o skeleton entra no primeiro paint e o conteúdo não causa layout shift. */
  min-height: 218px;
}

.cabecalho-continuar {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
gap: 16px;
padding: 0;
margin: 0 0 16px;
  border: 0;
  background: transparent;
  color: var(--cream);
  cursor: pointer;
  text-align: left;
}

.cabecalho-esquerda {
  display: inline-flex;
  align-items: center;
gap: 8px;
  min-width: 0;
  font-family: var(--display);
  font-size: clamp(16px, 3.8vw, 24px);
  line-height: 1;
}

.icone-play {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(244, 237, 224, 0.26);
  border-radius: 50%;
  color: var(--cream);
font-size: 12px;
padding-left: 4px;
}

.cabecalho-navegacao {
  display: inline-flex;
  align-items: center;
gap: 4px;
}

.cabecalho-seta {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  display: grid;
  place-items: center;
padding: 0;
  border: 0;
  background: transparent;
  color: var(--cream);
font-size: 24px;
  line-height: 1;
  opacity: .9;
  cursor: pointer;
}

.cabecalho-seta:disabled {
  opacity: .28;
  cursor: default;
}

.continuar-trilho {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - 24px) / 3);
gap: 16px;
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
padding: 0 0 4px;
}

.continuar-trilho::-webkit-scrollbar { display: none; }

.continuar-item {
  min-width: 0;
  scroll-snap-align: start;
  cursor: pointer;
  animation: subir .28s ease both;
}

.continuar-capa {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
padding: 0;
  overflow: hidden;
  border: 0;
border-radius: 8px;
  background: var(--ink-2);
  cursor: pointer;
}

.continuar-capa img,
.capa-vazia {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.capa-vazia {
  display: grid;
  place-items: center;
  color: var(--muted);
font-size: 12px;
  text-transform: uppercase;
  letter-spacing: .08em;
}

.continuar-capa::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(14, 12, 13, .55), transparent 50%);
  pointer-events: none;
}

.capa-faixa {
  position: absolute;
left: 8px;
right: 8px;
bottom: 8px;
  z-index: 2;
  display: block;
padding: 4px 8px;
  border-radius: 999px;
  background: rgba(70, 67, 69, .86);
  color: #f2ede5;
font-size: 12px;
  line-height: 1.15;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: left;
}

.continuar-item {
  position: relative;
}
/* botão "⋮" por cima da imagem (fora do botão da capa) */
.menu-pontos {
  position: absolute;
top: 4px;
right: 4px;
  z-index: 3;
  width: 32px;
  height: 32px;
padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #fff;
font-size: 24px;
  line-height: 1;
  text-shadow: 0 1px 8px rgba(0, 0, 0, .55);
  cursor: pointer;
}
.menu-pontos:hover {
  background: rgba(20, 16, 10, 0.45);
}

.continuar-titulo-linha {
  display: flex;
  align-items: center;
gap: 8px;
margin-top: 8px;
}

.continuar-titulo-linha h3 {
  min-width: 0;
  flex: 1 1 auto;
margin: 0;
  color: var(--cream);
font-size: 12px;
  line-height: 1.2;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.check-continuar {
  width: 26px;
  height: 26px;
  flex: 0 0 26px;
padding: 4px;
margin: -4px -4px -4px 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #9a3ce6;
  cursor: pointer;
  transition: background .15s, transform .15s;
}
.check-continuar:hover {
  background: rgba(154, 60, 230, 0.15);
}
.check-continuar:active {
  transform: scale(.88);
}

.check-continuar svg {
  display: block;
  width: 100%;
  height: 100%;
}

.continuar-meta {
margin: 4px 0 0;
  color: var(--muted);
font-size: 12px;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ponto {
margin: 0 4px;
  color: #7c747a;
}

.esqueleto-item {
  cursor: default;
}

.imagem-esqueleto {
  width: 100%;
  aspect-ratio: 16 / 9;
border-radius: 8px;
}

.linha-titulo,
.linha-meta {
margin-top: 8px;
  height: 10px;
  border-radius: 999px;
}

.linha-titulo { width: 82%; }
.linha-meta { width: 57%; height: 8px; margin-top: 8px; }

@media (max-width: 899px) {
  .continuar {
    min-height: 205px;
  }

  .continuar-trilho {
    grid-auto-columns: calc((100% - 12px) / 2);
  }
}

@media (max-width: 560px) {
  .continuar {
padding: 0 16px;
    min-height: 184px;
  }

  /* celular: 1 card e meio na tela (o meio card mostra que dá para rolar) */
  .continuar-trilho {
    grid-auto-columns: calc((100% - 12px) / 1.5);
gap: 16px;
  }

  .continuar-titulo-linha h3 {
font-size: 12px;
  }

  .continuar-meta {
font-size: 12px;
  }

  .cabecalho-esquerda {
font-size: 16px;
  }

  .icone-play {
    width: 26px;
    height: 26px;
    flex-basis: 26px;
  }

  .continuar-titulo-linha h3 {
font-size: 12px;
  }
}

/* data de estreia do próximo episódio, no canto de cima do card */
.capa-estreia {
  position: absolute;
top: 8px;
left: 8px;
  z-index: 2;
padding: 4px 8px;
  border-radius: 999px;
  background: var(--gold);
  color: #231803;
  font-family: var(--ui);
font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.02em;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}

/* folha de ações do "⋮" */
.acoes-titulo {
margin: 4px 40px 4px 0;
  font-family: var(--display);
font-size: 24px;
  font-weight: 700;
}
.acoes-sub {
margin: 0 0 16px;
font-size: 12px;
  color: var(--muted);
}
.acoes-lista {
  display: flex;
  flex-direction: column;
gap: 8px;
margin-top: 16px;
}
.acao {
  display: flex;
  align-items: center;
gap: 16px;
  width: 100%;
padding: 16px 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
border-radius: 16px;
  background: rgba(244, 237, 224, 0.03);
  color: var(--cream);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.acao:hover {
  border-color: rgba(244, 237, 224, 0.2);
}
.acao small {
  display: block;
margin-top: 4px;
font-size: 12px;
  font-weight: 400;
  color: var(--muted);
}
.acao-icone {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(244, 237, 224, 0.07);
font-size: 12px;
}
.acao-perigo {
  color: #eaa594;
}
</style>
