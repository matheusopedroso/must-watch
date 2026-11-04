/*
 * O escudo de spoiler nas telas (a regra: utils/spoiler.js; o visual: assets/components/_spoiler.scss,
 * importado por quem desenha o escudo — CartaoEpisodio e EpisodioView —, fora do CSS da Início).
 *
 *   const spoiler = useSpoiler()
 *   spoiler.protegido(serieChave, temporada, episodio)   esconder a imagem e a sinopse?
 *   spoiler.revelar(serieChave, temporada, episodio)     o toque em "Mostrar": vale até fechar o app
 *
 * O que foi revelado fica só na memória (a sessão): ao abrir o app de novo, volta a esconder o que
 * você ainda não viu. Marcar como visto tira o escudo para sempre (é o próprio histórico).
 * Escondido, a imagem é a de 92 px (~2 KB) borrada: a nítida só baixa se você revelar.
 */
import { reactive } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { escondeSpoilers } from '@/utils/aparencia'
import { chaveDoSpoiler, escondeSpoiler } from '@/utils/spoiler'

const revelados = reactive(new Set())

export function useSpoiler() {
  const config = useConfigStore()
  const historico = useHistoricoStore()

  function protegido(serieChave, temporada, episodio) {
    if (!serieChave) return false
    return escondeSpoiler({
      ligado: escondeSpoilers(config.aparencia),
      comecou: historico.temEpisodiosDaSerie(serieChave),
      serieVista: historico.serieMarcadaAMao(serieChave),
      visto: historico.episodioVisto(serieChave, temporada, episodio),
      revelado: revelados.has(chaveDoSpoiler(serieChave, temporada, episodio)),
    })
  }
  const revelar = (serieChave, temporada, episodio) => { revelados.add(chaveDoSpoiler(serieChave, temporada, episodio)) }

  return { protegido, revelar }
}
