<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useHistoricoStore } from '@/stores/historico'
import { useContinuarStore } from '@/stores/continuar'
import { useUiStore } from '@/stores/ui'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useProgressoStore } from '@/stores/progresso'
import { useTraktStore } from '@/stores/trakt'
import ModalAcoes from './ModalAcoes.vue'
import CabecalhoSecao from './CabecalhoSecao.vue'
import { episodiosDaTemporada, imagem, resumoSerie, temChave, tmdb } from '@/services/tmdb'
import { useTrilho } from '@/composables/useTrilho'
import { carimboDeItem, dataDoGrupo, maisRecentes } from '@/utils/filaContinuar'

const MAX_ITENS = 30
const router = useRouter()
const historico = useHistoricoStore()
const continuarStore = useContinuarStore()
const ui = useUiStore()
const acompanhamento = useAcompanhamentoStore()
const progresso = useProgressoStore()
const trakt = useTraktStore()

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

// Maior data entre Trakt (`ultimaAssistidaEm`) e app (`quando`) — ver utils/filaContinuar.js
const carimboItem = carimboDeItem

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
 * Consulta enxuta do filme, só para o card: pôster, fundo e duração. Não usa `detalhes()`
 * porque aquele traz elenco, trailers, provedores e imagens — coisa de página de título.
 */
async function resumoFilme(id) {
  try {
    const d = await tmdb(`movie/${id}`)
    if (!d) return null
    return {
      titulo: d.title || d.original_title || '',
      poster: d.poster_path || null,
      fundo: d.backdrop_path || null,
      duracao: Number(d.runtime || 0),
      ano: String(d.release_date || '').slice(0, 4),
    }
  } catch {
    return null
  }
}

/*
 * Os filmes da faixa.
 *
 * Eles entram junto com as séries, na mesma ordem cronológica: a faixa é "o que você andou
 * vendo", e um filme assistido ontem importa mais que uma série parada há meses.
 *
 * Fica de fora o filme marcado à mão como "vi antes" (o botão "Já vi" dos carrosséis): ele
 * não tem data real, só a de quando o botão foi clicado, e iria para o topo sem motivo. Os
 * do Trakt também chegam como "antes", mas com a data da reprodução, então seguem.
 *
 * Custo: o TMDB é consultado só na primeira vez de cada filme — o pôster é guardado no
 * histórico (completarPoster) e nas próximas aberturas vem de lá.
 */
async function resolverFilmes() {
  // só os mais recentes podem caber na faixa: não adianta resolver o resto
  const candidatos = maisRecentes(
    (historico.itens || [])
      .filter((item) => item?.tipo === 'filme' && !(item.visto === 'antes' && item.origem !== 'trakt'))
      .map((item) => ({ item, quando: carimboItem(item) })),
    (c) => c.quando,
    MAX_ITENS,
  )

  return Promise.all(candidatos.map(async ({ item, quando }) => {
    /*
     * O card desta faixa é deitado: o que serve nele é a CENA (backdrop, 16:9), não o pôster
     * (2:3), que fica esticado e cortado. Por isso a condição é `!item.fundo` e não
     * `!item.poster`: antes, bastava ter o pôster guardado para o TMDB nunca mais ser
     * consultado, e o card caía no pôster para sempre a partir da segunda abertura.
     */
    const filme = item.fundo ? null : await resumoFilme(Number(item.id))
    if (filme) historico.completarImagens(item.chave, { poster: filme.poster, fundo: filme.fundo })

    return {
      chave: item.chave,
      id: Number(item.id),
      tipo: 'filme',
      titulo: item.titulo || filme?.titulo || 'Filme',
      // cena primeiro; o pôster é só o último recurso de quem não tem cena no TMDB
      imagem: item.fundo || filme?.fundo || item.poster || filme?.poster || null,
      etiqueta: 'Filme',
      detalhe: String(item.ano || filme?.ano || '') || 'Filme',
      duracao: formatarDuracao(filme?.duracao),
      quando,
      temporada: null,
      episodio: null,
      poster: item.poster || filme?.poster || null,
    }
  }))
}

/* Séries marcadas à mão (sem nenhum episódio registrado) */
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
      // cena antes do pôster, como nos outros cards da faixa (ver resolverFilmes)
      imagem: item.fundo || item.poster || null,
      etiqueta: 'Série',
      detalhe: item.ano ? String(item.ano) : 'Série',
      duracao: '',
      quando: carimboItem(item),
      temporada: null,
      episodio: null,
      poster: item.poster || null,
    }))
}

/*
 * O que está pela metade (Trakt → store progresso).
 *
 * Duas coisas acontecem aqui:
 *  1. Quem já está na fila ganha a porcentagem e, se foi pausado depois da última vez que
 *     foi assistido, sobe na ordem — parar no meio ontem é mais recente que ter terminado
 *     um episódio na semana passada.
 *  2. Quem NÃO está na fila entra. É o caso que mais importa: o filme que você começou e
 *     nunca terminou não aparece em lugar nenhum do histórico, porque histórico é o que
 *     acabou. Sem isto, justamente o que se quer continuar ficava de fora.
 */
async function aplicarProgresso(fila) {
  const mapa = progresso.itens || {}
  const chaves = Object.keys(mapa)
  if (!chaves.length) return fila

  const porChave = new Map(fila.map((item) => [item.chave, item]))

  /*
   * Acima de 95% o servidor já marcou como assistido (ver QUASE_FIM em traktHistorico.js).
   * Aqui ele sai da faixa — senão voltaria pela porta dos fundos, agora como "assistido
   * recentemente", bem no topo.
   * A exceção é ter sido visto DEPOIS: aí é outra sessão, e o título volta normalmente.
   */
  const terminado = (chave) => {
    const p = mapa[chave]
    if (!p?.terminado) return false
    const item = porChave.get(chave)
    return Number(item?.quando || 0) <= Number(p.pausadoEm || 0)
  }

  for (const [chave, p] of Object.entries(mapa)) {
    const naFila = porChave.get(chave)
    if (!naFila || p.terminado) continue
    naFila.progresso = p.progresso
    naFila.quando = Math.max(Number(naFila.quando || 0), Number(p.pausadoEm || 0))
    /* o card aponta para o episódio PAUSADO, não para o seguinte: quem parou no meio do
       T2E7 quer voltar para o T2E7. Normalmente os dois coincidem (episódio pausado ainda
       não conta como visto), mas quando não coincidem é o pausado que vale. */
    if (p.tipo === 'serie' && p.temporada && p.episodio) {
      naFila.temporada = p.temporada
      naFila.episodio = p.episodio
      naFila.etiqueta = `T${p.temporada} · E${p.episodio}`
    }
  }

  /*
   * Os que não estavam na fila precisam do TMDB para virar cartão (terminado não vira). Aqui
   * vale o mesmo corte das outras fontes: 1 consulta por chave, e o progresso do Trakt também
   * acumula sem fim — resolver os 200 mais antigos para mostrar no máximo 30 é dinheiro fora.
   */
  const novos = await Promise.all(maisRecentes(
    chaves.filter((chave) => !porChave.has(chave) && !mapa[chave]?.terminado),
    (chave) => Number(mapa[chave]?.pausadoEm || 0),
    MAX_ITENS,
  )
    .map(async (chave) => {
      const p = mapa[chave]
      try {
        if (p.tipo === 'filme') {
          const filme = await resumoFilme(p.id)
          if (!filme) return null
          return {
            chave, id: p.id, tipo: 'filme', titulo: filme.titulo,
            imagem: filme.fundo || filme.poster, etiqueta: 'Filme',
            detalhe: filme.ano || 'Filme', duracao: formatarDuracao(filme.duracao),
            quando: Number(p.pausadoEm || 0), temporada: null, episodio: null,
            poster: filme.poster, progresso: p.progresso,
          }
        }
        const serie = await resumoSerie(p.id)
        if (!serie) return null
        return {
          chave, id: p.id, tipo: 'serie', titulo: serie.name,
          imagem: serie.backdrop_path || serie.poster_path,
          etiqueta: `T${p.temporada} · E${p.episodio}`,
          detalhe: 'Você parou no meio', duracao: '',
          quando: Number(p.pausadoEm || 0), temporada: p.temporada, episodio: p.episodio,
          poster: serie.poster_path, progresso: p.progresso,
        }
      } catch {
        return null
      }
    }))

  return [...fila.filter((item) => !terminado(item.chave)), ...novos.filter(Boolean)]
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
    // aparelho novo: o progresso ainda não veio para cá. Uma leitura, e só com o Trakt ligado.
    if (trakt.conectado && !Object.keys(progresso.itens || {}).length) await progresso.carregar()

    const gruposComEpisodios = agruparEpisodios()
    /*
     * Só os MAX_ITENS mais recentes são resolvidos: cada série resolvida custa duas consultas
     * ao TMDB, e `episodiosVistos` só cresce — sem este corte, quem acompanha 80 séries pagava
     * 160 consultas para ver 30 cartões. A data usada aqui é a mesma que o cartão terá depois
     * (utils/filaContinuar.js), então nada que apareceria fica de fora.
     */
    const registroDe = (chave) => (historico.itens || []).find((i) => i?.chave === chave)
    const grupos = maisRecentes(
      [...gruposComEpisodios.values()],
      (g) => dataDoGrupo(g, registroDe(g.serieChave), (progresso.itens || {})[g.serieChave]),
      MAX_ITENS,
    )

    // Uma série com erro na API não derruba o carrossel inteiro
    const [series, filmes] = await Promise.all([
      Promise.all(grupos.map((g) => resolverSerie(g).catch(() => null))),
      resolverFilmes().catch(() => []),
    ])
    const manuais = resolverSeriesManuais(gruposComEpisodios)

    // Uma fila só para séries e filmes. O relógio é a data real de visualização
    // (`ultimaAssistidaEm` do Trakt ou `quando` do app), não a ordem de chegada das
    // requisições ao TMDB — então um filme aparece entre duas séries exatamente onde o
    // histórico diz que ele foi visto.
    const comProgresso = await aplicarProgresso([...series.filter(Boolean), ...manuais, ...filmes])

    const combinados = comProgresso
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
    item.tipo === 'filme' && {
      id: 'assisti', icone: '✓', rotulo: 'Já assisti', descricao: 'Entra em Assistidos e sai desta faixa',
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
  else if (acao === 'assisti') marcarFilmeAssistido(item)
  else if (acao === 'remover') remover(item)
  else if (acao === 'pausar') pausar(item)
}

/*
 * "Já assisti" do card de filme. Faz duas coisas, e a segunda não é opcional:
 *   1. entra no histórico como assistido hoje;
 *   2. sai da faixa.
 * Sem a segunda, o filme iria para o TOPO do Continuar assistindo — acabou de ganhar a data
 * de hoje —, que é o oposto do que a pessoa quis dizer ao marcar como assistido.
 * Vale principalmente para o filme que veio só do playback: ele nem está no histórico ainda.
 */
async function marcarFilmeAssistido(item) {
  if (!(await ui.exigirLogin('visto', () => marcarFilmeAssistido(item)))) return
  if (item.tipo !== 'filme') return

  historico.marcar({
    chave: item.chave,
    tipo: 'filme',
    id: item.id,
    titulo: item.titulo,
    ano: Number(item.detalhe) || null,
    poster: item.poster,
  }, 'hoje')
  continuarStore.ocultar(item.chave) // depois de marcar: a ocultação precisa ser mais recente

  ui.avisar(`“${item.titulo}” marcado como assistido ✓`)
  itemMenu.value = null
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
    <CabecalhoSecao
      id="continuar"
      titulo="Continuar Assistindo"
      secao-inicio="continuar"
      rotulo-voltar="Voltar títulos de continuar assistindo"
      rotulo-avancar="Avançar títulos de continuar assistindo"
      :pode-voltar="trilho.podeVoltar.value"
      :pode-avancar="trilho.podeAvancar.value"
      @voltar="trilho.rolar(-1)"
      @avancar="trilho.rolar(1)"
    >
      <!-- o ▶ precisa de um empurrão para ficar centrado no círculo -->
      <template #icone><span class="cabecalho-secao-icone play" aria-hidden="true">▶</span></template>
    </CabecalhoSecao>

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
          <span v-else-if="item.progresso" class="capa-selo progresso">{{ item.progresso }}%</span>
          <span v-else-if="item.duracao" class="capa-selo">{{ item.duracao }}</span>

          <!-- quanto falta, na borda de baixo da capa (Trakt → /sync/playback) -->
          <span
            v-if="item.progresso"
            class="barra-progresso"
            role="img"
            :aria-label="`${item.progresso}% assistido`"
          >
            <i :style="{ width: `${Math.min(100, item.progresso)}%` }"></i>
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
  color: var(--sobre-destaque);
}
/* a porcentagem fica em dourado discreto: é informação, não chamada para ação */
.capa-selo.progresso { color: var(--gold); }

.barra-progresso {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  height: 4px;
  background: rgba(10, 8, 5, 0.62);
}
.barra-progresso i {
  display: block;
  height: 100%;
  background: var(--gold);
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
