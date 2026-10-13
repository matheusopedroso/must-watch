/*
 * A fila do "Continuar assistindo": junta as fontes, consulta o TMDB só para o que pode
 * aparecer e devolve os cartões prontos, na ordem. As regras de cada cartão estão em
 * utils/cartaoContinuar.js; o corte "antes de consultar", em utils/filaContinuar.js.
 *
 * Fontes, numa fila só e pela data real de visualização:
 *   séries com episódios vistos  → o próximo episódio (services/proximoEpisodio.js)
 *   séries marcadas à mão         → a página da série (sem consulta)
 *   progresso do Trakt            → o que ficou pela metade (é só por aqui que filme entra:
 *                                   filme assistido até o fim não tem o que continuar)
 *
 * ─── O que isto custa ─────────────────────────────────────────────────────────
 * Só os MAX_ITENS mais recentes de cada fonte são resolvidos: `episodiosVistos` só cresce, e
 * sem o corte quem acompanha 80 séries pagaria 160 consultas para ver 30 cartões. As
 * consultas ficam em cache; o Firestore é lido uma vez só, no aparelho novo com Trakt
 * (o progresso ainda não estava aqui).
 */
import { computed, ref, watch } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useContinuarStore } from '@/stores/continuar'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useProgressoStore } from '@/stores/progresso'
import { useTraktStore } from '@/stores/trakt'
import { resumoSerie } from '@/services/tmdb/series'
import { temChave, tmdb } from '@/services/tmdb/cliente'
import { proximoEpisodio } from '@/services/proximoEpisodio'
import { agruparEpisodios } from '@/utils/proximoEpisodio'
import { carimboDeItem, dataDoGrupo, maisRecentes } from '@/utils/filaContinuar'
import {
  MAX_ITENS,
  aplicarProgressoNaFila,
  cartaoDaSerie,
  cartaoDoProgresso,
  ordenarFila,
  progressoDeFora,
  seriesManuais,
} from '@/utils/cartaoContinuar'

/*
 * Consulta enxuta do filme, só para o cartão: pôster, cena e duração. Não usa `detalhes()`,
 * que traz elenco, trailers, provedores e imagens — coisa de página de título.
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

export function useFilaContinuar() {
  const historico = useHistoricoStore()
  const continuarStore = useContinuarStore()
  const acompanhamento = useAcompanhamentoStore()
  const progresso = useProgressoStore()
  const trakt = useTraktStore()

  const itens = ref([])
  const temHistorico = computed(() =>
    (historico.itens?.length || 0) > 0 || Object.keys(historico.episodiosVistos || {}).length > 0)
  // com histórico no aparelho, o esqueleto aparece desde o 1º desenho: a seção não entra vazia
  const carregando = ref(temHistorico.value)
  let rodada = 0 // só a carga mais recente escreve na tela

  const registroDe = (chave) => (historico.itens || []).find((i) => i?.chave === chave)

  /* séries com episódios vistos: só as MAX_ITENS mais recentes vão ao TMDB */
  async function series(grupos) {
    const recentes = maisRecentes(
      [...grupos.values()],
      (g) => dataDoGrupo(g, registroDe(g.serieChave), (progresso.itens || {})[g.serieChave]),
      MAX_ITENS,
    )
    // uma série com erro na API não derruba a faixa inteira
    const cartoes = await Promise.all(recentes.map(async (g) => {
      const proximo = await proximoEpisodio(g).catch(() => null)
      return proximo ? cartaoDaSerie(g, proximo, registroDe(g.serieChave)) : null
    }))
    return cartoes.filter(Boolean)
  }

  /* o progresso do Trakt: anota quem está na fila e traz quem ficou pela metade e não está */
  async function comProgresso(fila) {
    const mapa = progresso.itens || {}
    if (!Object.keys(mapa).length) return fila
    const deFora = maisRecentes(
      progressoDeFora(mapa, new Set(fila.map((i) => i.chave)), (chave) => carimboDeItem(registroDe(chave))),
      (chave) => Number(mapa[chave]?.pausadoEm || 0),
      MAX_ITENS,
    )
    const novos = await Promise.all(deFora.map(async (chave) => {
      const p = mapa[chave]
      const resumo = await (p.tipo === 'filme' ? resumoFilme(p.id) : resumoSerie(p.id)).catch(() => null)
      return cartaoDoProgresso(chave, p, resumo)
    }))
    return [...aplicarProgressoNaFila(fila, mapa), ...novos.filter(Boolean)]
  }

  async function carregar() {
    const minha = ++rodada
    if (!temChave() || !temHistorico.value) {
      itens.value = []
      carregando.value = false
      return
    }
    carregando.value = true
    try {
      // aparelho novo: o progresso ainda não veio para cá. Uma leitura, e só com o Trakt ligado.
      if (trakt.conectado && !Object.keys(progresso.itens || {}).length) await progresso.carregar()

      const grupos = agruparEpisodios(historico.episodiosVistos)
      const daSeries = await series(grupos).catch(() => [])
      const fila = await comProgresso([...daSeries, ...seriesManuais(historico.itens, new Set(grupos.keys()))])
      const prontos = ordenarFila(fila, {
        estaOculto: continuarStore.estaOculto,
        estaPausada: acompanhamento.estaPausada, // pausada: só volta ao retomar
      })
      if (minha === rodada) itens.value = prontos
    } catch (erro) {
      console.error('[Must Watch] Falha ao carregar Continuar assistindo:', erro)
      if (minha === rodada) itens.value = []
    } finally {
      if (minha === rodada) carregando.value = false
    }
  }

  // marcar, ocultar ou pausar qualquer coisa refaz a fila (as consultas estão em cache)
  watch(
    [() => historico.itens, () => historico.episodiosVistos, () => continuarStore.ocultos, () => acompanhamento.estado.pausadas],
    carregar,
    { deep: true, immediate: true },
  )

  return { itens, carregando, temHistorico }
}
