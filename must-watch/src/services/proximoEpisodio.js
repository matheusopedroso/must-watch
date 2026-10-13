/*
 * O próximo episódio de uma série em andamento, com o TMDB: resumo da série + a temporada do
 * episódio. As duas consultas ficam em cache (memória e aparelho), então quem já abriu a
 * Início — o "Continuar assistindo" resolve as mesmas séries — não paga nada de novo.
 *
 *   grupo: um item de agruparEpisodios (utils/proximoEpisodio.js)
 *   → { serie, temporada, episodio } | null   (null: em dia com tudo que existe, ou erro)
 */
import { episodiosDaTemporada, resumoSerie } from '@/services/tmdb/series'
import { maiorProgresso, proximoCandidato } from '@/utils/proximoEpisodio'

export async function proximoEpisodio(grupo) {
  const serie = await resumoSerie(grupo.id)
  if (!serie) return null
  const candidato = proximoCandidato(serie, maiorProgresso(grupo.episodios))
  if (!candidato) return null
  const episodios = await episodiosDaTemporada(grupo.id, candidato.temporada)
  const episodio = episodios.find((e) => e.numero === candidato.episodio)
  if (!episodio) return null
  return { serie, temporada: candidato.temporada, episodio }
}
