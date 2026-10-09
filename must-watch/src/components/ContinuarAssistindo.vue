<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useHistoricoStore } from '@/stores/historico'
import { useContinuarStore } from '@/stores/continuar'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import ModalAcoes from './ModalAcoes.vue'
import MenuSecaoInicio from './MenuSecaoInicio.vue'
import { episodiosDaTemporada, imagem, resumoSerie, temChave } from '@/services/tmdb'
import { useTrilho } from '@/composables/useTrilho'

const MAX_ITENS = 30
const router = useRouter()
const historico = useHistoricoStore()
const continuarStore = useContinuarStore()
const ui = useUiStore()
const conta = useContaStore()
const acompanhamento = useAcompanhamentoStore()

const itens = ref([])
const token = ref(0)
// setas do cabeçalho + arrastar com o mouse (o clique depois de arrastar não abre o card)
const trilhoRef = ref(null)
const trilho = useTrilho(trilhoRef)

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

/*
 * Séries marcadas à mão (sem episódio registrado). Filmes não entram: um filme
 * marcado como visto já terminou, não há o que continuar.
 */
function resolverSeriesManuais(gruposComEpisodios) {
  const chavesComEpisodios = new Set(gruposComEpisodios.keys())
  return (historico.itens || [])
    // marcada à mão como "vi antes" (ex.: "Já vi" no carrossel) é série terminada: não há o que
    // continuar. As do Trakt também vêm como "antes", mas seguem (o progresso é pelos episódios)
    .filter((item) => item?.tipo === 'serie' && !chavesComEpisodios.has(item.chave)
      && !(item.visto === 'antes' && item.origem !== 'trakt'))
    .map((item) => ({
      chave: item.chave,
      id: Number(item.id),
      tipo: item.tipo,
      titulo: item.titulo,
      imagem: item.poster || item.fundo || null,
      etiqueta: 'Série',
      detalhe: item.ano ? String(item.ano) : 'Série',
      duracao: '',
      quando: carimboItem(item),
      temporada: null,
      episodio: null,
      poster: item.poster || null,
    }))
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
    const manuais = resolverSeriesManuais(gruposComEpisodios)

    // Uma única fila global para as séries. O relógio de visualização
    // vem do Trakt/Firebase (`ultimaAssistidaEm`) e não da ordem de chegada
    // das requisições ao TMDB. Assim um filme pode aparecer entre duas séries
    // exatamente conforme a ordem real do histórico.
    const combinados = [...series.filter(Boolean), ...manuais]
      .filter((item) => !continuarStore.estaOculto(item.chave, item.quando))
      .filter((item) => !acompanhamento.estaPausada(item.chave)) // pausada: só volta ao retomar
      .sort((a, b) => {
        const delta = Number(b.quando || 0) - Number(a.quando || 0)
        if (delta !== 0) return delta
        return String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR')
      })
      .slice(0, MAX_ITENS)

    if (meu !== token.value) return
    itens.value = combinados
  } catch (erro) {
    console.error('[Must Watch] Falha ao carregar Continuar assistindo:', erro)
    if (meu === token.value) itens.value = []
  } finally {
    if (meu === token.value) carregando.value = false
  }
}

/*
 * Série com próximo episódio: abre a página do EPISÓDIO (sinopse, elenco, "Visto", onde assistir).
 * Custo: a temporada e o resumo da série já estão em cache (o card usou); o episódio faz
 * 1 consulta ao TMDB e as fotos do elenco ~1–3 leituras no Firestore (guardadas na sessão).
 */
function continuar(item) {
  if (item.tipo === 'serie' && item.temporada && item.episodio) {
    router.push({
      name: 'episodio',
      params: { serieId: item.id, temporada: item.temporada, episodio: item.episodio },
    })
    return
  }

  // série marcada à mão (sem episódio): abre a página da série
  router.push({
    name: 'detalhes',
    params: { tipo: item.tipo || 'serie', id: item.id },
  })
}

/* ── ações do card ── */
const itemMenu = ref(null) // card com o menu "⋮" aberto
const opcoesMenu = computed(() => {
  const item = itemMenu.value
  if (!item) return []
  return [
    item.tipo === 'serie' && item.temporada && !item.estreia && {
      id: 'visto', icone: '✓', rotulo: `Marcar ${item.etiqueta} como visto`, descricao: 'O card passa para o próximo episódio',
    },
    { id: 'onde', icone: '▶', rotulo: 'Onde assistir', descricao: 'Abre a lista de streamings do TMDB', href: linkOndeAssistir(item) },
    item.tipo === 'serie' && {
      id: 'pausar', icone: 'pausar', rotulo: 'Pausar série', descricao: 'Sai daqui e de "Suas estreias" até você retomar (na página da série)',
    },
    { id: 'remover', icone: '✕', rotulo: 'Remover do Continuar assistindo', descricao: 'Volta se você assistir algo novo dele', perigo: true },
  ].filter(Boolean)
})
function escolherMenu(acao) {
  const item = itemMenu.value
  if (acao === 'visto') marcarVisto(item)
  else if (acao === 'remover') remover(item)
  else if (acao === 'pausar') pausar(item)
}

/* marca o episódio do card como visto: o card passa para o episódio seguinte */
async function marcarVisto(item) {
  if (!(await ui.exigirLogin('visto', () => marcarVisto(item)))) return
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

function pausar(item) {
  acompanhamento.alternarPausa(item)
  ui.avisar(`“${item.titulo}” pausada`, { desfazer: () => acompanhamento.alternarPausa(item) })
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

watch(
  [() => historico.itens, () => historico.episodiosVistos, () => continuarStore.ocultos, () => acompanhamento.estado.pausadas],
  () => carregar(),
  { deep: true, immediate: true },
)

// rolagem e tamanho da tela o useTrilho já acompanha; aqui, quando os cards chegam
watch(() => itens.value.length, () => nextTick(trilho.atualizar))
</script>

<template>
  <section
    v-if="temHistorico"
    class="continuar"
    aria-labelledby="continuar-titulo"
  >
    <div class="cabecalho-secao">
      <span class="cabecalho-secao-titulo">
        <span class="cabecalho-secao-icone play" aria-hidden="true">▶</span>
        <span id="continuar-titulo">Continuar Assistindo</span>
      </span>
      <span class="cabecalho-secao-nav">
        <button
          class="cabecalho-secao-seta"
          type="button"
          aria-label="Voltar títulos de continuar assistindo"
          :disabled="!trilho.podeVoltar.value"
          @click="trilho.rolar(-1)"
        >‹</button>
        <button
          class="cabecalho-secao-seta"
          type="button"
          aria-label="Avançar títulos de continuar assistindo"
          :disabled="!trilho.podeAvancar.value"
          @click="trilho.rolar(1)"
        >›</button>
        <MenuSecaoInicio secao="continuar" />
      </span>
    </div>

    <div
      ref="trilhoRef"
      class="continuar-trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      aria-label="Filmes e séries para continuar assistindo"
      v-on="trilho.eventos"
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

          <!-- selo no padrão dos cards do app (CartaoNovidade): estreia do próximo episódio
               ou a duração; temporada/episódio já aparecem embaixo do card -->
          <span v-if="item.estreia" class="capa-selo estreia">Próximo: {{ item.estreia }}</span>
          <span v-else-if="item.duracao" class="capa-selo">{{ item.duracao }}</span>
        </button>
        <button
          class="menu-pontos"
          type="button"
          :aria-label="`Opções de ${item.titulo}`"
          @click.stop="itemMenu = item"
        >
          ⋮
        </button>

        <div class="continuar-titulo-linha d-flex align-center gap-sx m-t-sx">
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
  <ModalAcoes
    :aberto="Boolean(itemMenu)"
    :titulo="itemMenu?.titulo"
    :subtitulo="itemMenu?.tipo === 'serie' && itemMenu?.temporada ? `${itemMenu.etiqueta} · ${itemMenu.detalhe}` : ''"
    :opcoes="opcoesMenu"
    @escolher="escolherMenu"
    @fechar="itemMenu = null"
  />
</template>

<style scoped>
.continuar {
  /* largura do container da página (HomeView) */
  margin-bottom: 32px;
  /* Reserva o espaço da seção antes das respostas do TMDB chegarem.
     Assim o skeleton entra no primeiro paint e o conteúdo não causa layout shift. */
  min-height: 218px;
}

.continuar-trilho {
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - 32px) / 3);
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  padding: 0 0 4px;
}

.continuar-trilho::-webkit-scrollbar { display: none; }

/* arrastar com o mouse (no celular o dedo já rola) */
@media (hover: hover) and (pointer: fine) {
  .continuar-trilho { cursor: grab; }
}
.continuar-trilho.arrastando {
  cursor: grabbing;
  scroll-snap-type: none;
  user-select: none;
}
.continuar-trilho.arrastando .continuar-item,
.continuar-trilho.arrastando .continuar-capa { cursor: grabbing; }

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

/* selo do card: mesmo do CartaoNovidade (Descobrir) */
.capa-selo {
  position: absolute;
  left: 8px;
  bottom: 8px;
  z-index: 2;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(10, 8, 5, 0.82);
  color: var(--cream);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  font-family: var(--ui);
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
}
.capa-selo.estreia {
  background: var(--gold);
  color: #231803;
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
    grid-auto-columns: calc((100% - 16px) / 2);
  }
}

@media (max-width: 560px) {
  .continuar {
    min-height: 184px;
  }

  /* celular: 1 card e meio na tela (o meio card mostra que dá para rolar) */
  .continuar-trilho {
    grid-auto-columns: calc((100% - 16px) / 1.5);
  }
}

</style>
