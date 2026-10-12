/*
 * "O que eu quero ver hoje?" — o que o app JÁ TEM NA MÃO, juntado para o motor de escolha.
 *
 * Nada aqui grava, e a única coisa que consulta é `seriesEmAndamento` (as mesmas consultas do
 * "Continuar assistindo", que a Início já deixou em cache). O resto é ler stores que já estão
 * em memória: Quero ver, listas, histórico, avaliações, "Não me mostre", pausas.
 *
 * Separado de useEscolhasDeHoje.js (a conversa: perguntas, busca, trocas) para cada um ter um
 * assunto só: este responde "o que a pessoa tem", aquele "o que oferecer agora".
 *
 *   const acervo = useAcervoDeHoje()
 *   const { mapa, emListas } = acervo.proprio()
 *   const contexto = acervo.contexto({ mapa, emListas }, { meusStreamings, extras })
 *   const series = await acervo.seriesEmAndamento()
 */
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useConfigStore } from '@/stores/config'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useContinuarStore } from '@/stores/continuar'
import { useProgressoStore } from '@/stores/progresso'
import { proximoEpisodio } from '@/services/proximoEpisodio'
import { agruparEpisodios } from '@/utils/proximoEpisodio'
import { dataDoGrupo, maisRecentes } from '@/utils/filaContinuar'
import { estaOculto } from '@/utils/naoMostrar'
import { generosFavoritos } from '@/utils/queroVerHoje'

/*
 * Quantas séries em andamento resolver: as mais recentes. Quem acompanha 80 séries não paga
 * 160 consultas por uma resposta.
 */
export const SERIES_EM_ANDAMENTO = 3

export function useAcervoDeHoje() {
  const listas = useListasStore()
  const historico = useHistoricoStore()
  const avaliacoes = useAvaliacoesStore()
  const config = useConfigStore()
  const acompanhamento = useAcompanhamentoStore()
  const continuarStore = useContinuarStore()
  const progresso = useProgressoStore()

  /*
   * Map(chave → mídia) de tudo que a pessoa já separou (Quero ver e listas), e de que lista
   * cada um veio. O histórico entra no mapa só para dizer o gênero do que ela avaliou — quem
   * vira candidato é filtrado depois, sem os vistos.
   */
  function proprio() {
    const mapa = new Map()
    const emListas = new Map()
    for (const item of listas.queroVer || []) if (item?.chave) mapa.set(item.chave, item)
    for (const lista of listas.listas || []) {
      for (const item of lista.itens || []) {
        if (!item?.chave) continue
        if (!mapa.has(item.chave)) mapa.set(item.chave, item)
        if (!emListas.has(item.chave)) emListas.set(item.chave, lista.nome)
      }
    }
    for (const item of historico.itens || []) if (item?.chave && !mapa.has(item.chave)) mapa.set(item.chave, item)
    return { mapa, emListas }
  }

  /* o `contexto` que o motor (utils/queroVerHoje.js) recebe: tudo que ele precisa saber dela */
  function contexto({ mapa, emListas }, { meusStreamings, extras }) {
    return {
      meusStreamings,
      extras,
      queroVer: new Set((listas.queroVer || []).map((i) => i.chave).filter(Boolean)),
      emListas,
      vistos: new Set((historico.itens || []).map((i) => i.chave).filter(Boolean)),
      generosFavoritos: generosFavoritos(avaliacoes.dados, mapa),
      ehOculto: (midia) => estaOculto(midia, config.naoMostrar),
    }
  }

  /*
   * As séries em andamento, da mais recente para a mais antiga, com o próximo episódio. Mesma
   * ordem e mesmas exclusões do "Continuar assistindo": pausada ou tirada de lá não volta por
   * aqui.
   */
  async function seriesEmAndamento() {
    const registroDe = (chave) => (historico.itens || []).find((i) => i?.chave === chave)
    const dataDe = (g) => dataDoGrupo(g, registroDe(g.serieChave), (progresso.itens || {})[g.serieChave])
    const grupos = [...agruparEpisodios(historico.episodiosVistos).values()]
      .filter((g) => !acompanhamento.estaPausada(g.serieChave) && !continuarStore.estaOculto(g.serieChave, dataDe(g)))
    const recentes = maisRecentes(grupos, dataDe, SERIES_EM_ANDAMENTO)
    const resolvidas = await Promise.all(recentes.map((g) => proximoEpisodio(g).catch(() => null)))
    return resolvidas.filter(Boolean)
  }

  /* o próximo episódio de UMA série, já com o que a pessoa acabou de marcar ("Já vi") */
  async function seguinteDaSerie(serieChave) {
    const grupo = agruparEpisodios(historico.episodiosVistos).get(serieChave)
    return grupo ? proximoEpisodio(grupo).catch(() => null) : null
  }

  return { proprio, contexto, seriesEmAndamento, seguinteDaSerie }
}
