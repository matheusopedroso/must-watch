import { episodiosDaTemporada } from '@/services/tmdb'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

/*
 * Ao marcar um episódio como visto, oferece marcar também o que vem antes:
 *  - os episódios anteriores da mesma temporada (1 … N-1) ainda não marcados;
 *  - as temporadas anteriores que ainda não estão completas (sem os especiais).
 * Tudo numa pergunta só. "Só este" mantém só o que foi marcado.
 * Para as temporadas anteriores, a quantidade de episódios vem dos detalhes da série
 * (sem consulta); a lista para gravar é buscada só se a pessoa confirmar (em cache).
 */
export function useMarcarAnteriores() {
  const historico = useHistoricoStore()
  const ui = useUiStore()

  // temporadas da série no formato { numero, episodios } (detalhes normalizados ou resposta crua do TMDB)
  const temporadasDe = (serie) => (serie?.temporadasDetalhes
    || (serie?.seasons || []).map((s) => ({ numero: s.season_number, episodios: s.episode_count })))
    .filter((t) => Number(t.numero) > 0)

  const faltandoNa = (serieChave, temporada, ate) => Array.from({ length: Math.max(0, Number(ate)) }, (_, i) => i + 1)
    .filter((n) => !historico.episodioVisto(serieChave, temporada, n))

  return async function oferecerAnteriores({ serieChave, serieId, temporada, numero, serie, dadosSerie = serie }) {
    const episodiosFaltando = faltandoNa(serieChave, temporada, Number(numero) - 1)
    const temporadasIncompletas = temporadasDe(dadosSerie)
      .filter((t) => Number(t.numero) < Number(temporada) && t.episodios > 0)
      .filter((t) => faltandoNa(serieChave, t.numero, t.episodios).length > 0)
      .map((t) => Number(t.numero))
    if (!episodiosFaltando.length && !temporadasIncompletas.length) return false

    const partes = []
    if (episodiosFaltando.length) {
      partes.push(episodiosFaltando.length === 1
        ? `o episódio ${episodiosFaltando[0]} desta temporada`
        : `os episódios ${episodiosFaltando[0]} ao ${episodiosFaltando[episodiosFaltando.length - 1]} desta temporada`)
    }
    if (temporadasIncompletas.length) {
      const lista = temporadasIncompletas.length === 1
        ? `a temporada ${temporadasIncompletas[0]}`
        : `as temporadas ${temporadasIncompletas.slice(0, -1).join(', ')} e ${temporadasIncompletas[temporadasIncompletas.length - 1]}`
      partes.push(lista)
    }
    const marcar = await ui.confirmar({
      grupo: `Temporada ${temporada}`,
      titulo: temporadasIncompletas.length ? 'Marcar o que vem antes também?' : 'Marcar os anteriores também?',
      mensagem: `Você marcou o episódio ${numero}. Marcar também ${partes.join(' e ')} como vist${temporadasIncompletas.length || episodiosFaltando.length > 1 ? 'os' : 'o'}?`,
      confirmar: 'Marcar todos',
      cancelar: 'Só este',
    })
    if (!marcar) return false

    if (episodiosFaltando.length) await historico.alternarTemporada(serieChave, temporada, episodiosFaltando, serie, false)
    // temporadas anteriores: só os episódios já lançados e ainda não marcados
    const hoje = new Date().toISOString().slice(0, 10)
    for (const t of temporadasIncompletas) {
      const episodios = await episodiosDaTemporada(serieId, t).catch(() => [])
      const numeros = episodios
        .filter((e) => !e.data || e.data <= hoje)
        .map((e) => e.numero)
        .filter((n) => !historico.episodioVisto(serieChave, t, n))
      if (numeros.length) await historico.alternarTemporada(serieChave, t, numeros, serie, false)
    }
    ui.avisar(temporadasIncompletas.length ? `Tudo até o episódio ${numero} da temporada ${temporada} marcado ✓` : `Episódios 1 ao ${numero} marcados como vistos ✓`)
    return true
  }
}
