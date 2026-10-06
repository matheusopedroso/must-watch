import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

/*
 * Ao marcar um episódio como visto, oferece marcar também os anteriores da mesma
 * temporada que ainda não estão marcados (ex.: marcou o 5 → pergunta pelo 1 ao 4).
 * Os números são sequenciais (1 … N-1): não precisa buscar a lista de episódios.
 * "Só este" mantém só o que foi marcado.
 */
export function useMarcarAnteriores() {
  const historico = useHistoricoStore()
  const ui = useUiStore()

  return async function oferecerAnteriores({ serieChave, temporada, numero, serie }) {
    const faltando = Array.from({ length: Math.max(0, Number(numero) - 1) }, (_, i) => i + 1)
      .filter((n) => !historico.episodioVisto(serieChave, temporada, n))
    if (!faltando.length) return false

    const faixa = faltando.length === 1
      ? `o episódio ${faltando[0]}`
      : `${faltando.length} episódios anteriores (${faltando[0]} ao ${faltando[faltando.length - 1]})`
    const marcar = await ui.confirmar({
      grupo: `Temporada ${temporada}`,
      titulo: 'Marcar os anteriores também?',
      mensagem: `Você marcou o episódio ${numero}. Marcar também ${faixa} como visto${faltando.length > 1 ? 's' : ''}?`,
      confirmar: 'Marcar todos',
      cancelar: 'Só este',
    })
    if (!marcar) return false
    await historico.alternarTemporada(serieChave, temporada, faltando, serie, false)
    ui.avisar(`Episódios 1 ao ${numero} marcados como vistos ✓`)
    return true
  }
}
