import { episodiosDaTemporada } from '@/services/tmdb/series'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { lancadosNaoVistos, planejarAnteriores, temporadasDe, textosAnteriores } from '@/utils/anteriores'

/*
 * Ao marcar um episódio como visto, oferece marcar também o que vem antes:
 *  - os episódios anteriores da mesma temporada (1 … N-1) ainda não marcados;
 *  - as temporadas anteriores que ainda não estão completas (sem os especiais).
 * Tudo numa pergunta só. "Só este" mantém só o que foi marcado.
 * As regras (o que oferecer, os textos) ficam em utils/anteriores.js, com testes.
 * Para as temporadas anteriores, a quantidade de episódios vem dos detalhes da série
 * (sem consulta); a lista para gravar é buscada só se a pessoa confirmar (em cache).
 */
export function useMarcarAnteriores() {
  const historico = useHistoricoStore()
  const ui = useUiStore()

  return async function oferecerAnteriores({ serieChave, serieId, temporada, numero, serie, dadosSerie = serie }) {
    const visto = (t, n) => historico.episodioVisto(serieChave, t, n)
    const plano = planejarAnteriores({ temporada, numero, temporadas: temporadasDe(dadosSerie), visto })
    const textos = textosAnteriores({ numero, ...plano })
    if (!textos) return false

    const marcar = await ui.confirmar({
      grupo: `Temporada ${temporada}`,
      ...textos,
      confirmar: 'Marcar todos',
      cancelar: 'Só este',
    })
    if (!marcar) return false

    if (plano.episodios.length) await historico.alternarTemporada(serieChave, temporada, plano.episodios, serie, false)
    // temporadas anteriores: só os episódios já lançados e ainda não marcados
    for (const t of plano.temporadas) {
      const episodios = await episodiosDaTemporada(serieId, t).catch(() => [])
      const numeros = lancadosNaoVistos(episodios, (n) => visto(t, n))
      if (numeros.length) await historico.alternarTemporada(serieChave, t, numeros, serie, false)
    }
    ui.avisar(plano.temporadas.length ? `Tudo até o episódio ${numero} da temporada ${temporada} marcado ✓` : `Episódios 1 ao ${numero} marcados como vistos ✓`)
    return true
  }
}
