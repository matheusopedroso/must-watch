/*
 * Voltar para o app (ou para a aba) depois de um tempo parado relê o que pode ter mudado em OUTRO
 * aparelho da mesma conta: o histórico (episódios e títulos vistos), o que acompanha/pausou e o
 * progresso do Trakt (o "parei no meio"). Sem isto, a aba do computador aberta desde de manhã
 * mostrava o Continuar Assistindo de manhã, enquanto o celular já mostrava o de agora.
 *
 * Antes já havia o Trakt ao voltar (App.vue), mas ele só relê o histórico quando ELE mesmo trouxe
 * coisa nova — o que outro aparelho gravou no banco não chegava.
 *
 * Custo: o histórico é incremental (só o que mudou desde a última leitura deste aparelho), o
 * acompanhamento e o progresso são 1 leitura cada — e só depois de PAUSA_MS parado.
 */
import { useEventListener } from '@vueuse/core'
import { useHistoricoStore } from '@/stores/historico'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useProgressoStore } from '@/stores/progresso'
import { useTraktStore } from '@/stores/trakt'
import { useContaStore } from '@/stores/conta'

export const PAUSA_MS = 15 * 60 * 1000

/* passou tempo bastante desde a última leitura? (puro, para o teste) */
export const deveReler = (ultima, agora = Date.now(), pausa = PAUSA_MS) => agora - Number(ultima || 0) >= pausa

export function useAtualizarAoVoltar() {
  const historico = useHistoricoStore()
  const acompanhamento = useAcompanhamentoStore()
  const progresso = useProgressoStore()
  const trakt = useTraktStore()
  const conta = useContaStore()
  // a abertura já leu tudo: conta a partir dela
  let ultima = Date.now()
  let relendo = false

  async function reler() {
    if (relendo || !conta.usuario?.uid || !deveReler(ultima)) return
    relendo = true
    ultima = Date.now()
    try {
      await Promise.all([
        historico.recarregarFirebase(),
        acompanhamento.inicializarFirebase(true),
        trakt.conectado ? progresso.carregar() : null,
      ])
    } catch { /* fica com o que já tinha: tenta de novo na próxima volta */ } finally {
      relendo = false
    }
  }

  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') void reler()
  })
  // no computador, a aba pode estar à vista o tempo todo: voltar a mexer nela também conta
  useEventListener(window, 'focus', () => { void reler() })
}
