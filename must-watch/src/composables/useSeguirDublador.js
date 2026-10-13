/*
 * Seguir (ou deixar de seguir) um dublador: precisa de conta Google, e o plano tem um teto de
 * dubladores seguidos (utils/planos.js). Fica na conta, junto do que a pessoa acompanha
 * (stores/acompanhamento.js). Usado no botão da página do dublador
 * (components/pessoa/BotaoSeguirDublador.vue) e no passo "Vozes para seguir" das boas-vindas.
 *
 *   const { seguindo, alternar } = useSeguirDublador()
 *   seguindo(id)                 // true/false (reativo)
 *   await alternar({ id, nome, foto })  → true (seguindo agora) | false (deixou) | null (não deu)
 */
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { avisoLimiteDubladores } from '@/utils/planos'

export function useSeguirDublador() {
  const acompanhamento = useAcompanhamentoStore()
  const ui = useUiStore()
  const plano = usePlano()

  const seguindo = (id) => acompanhamento.estaSeguindoDublador(id)

  async function alternar(pessoa) {
    // sem Google: abre o "Entre para continuar" e, ao entrar, segue de onde parou
    if (!(await ui.exigirLogin('seguir', () => alternar(pessoa)))) return null
    if (!seguindo(pessoa.id) && plano.atingiu('dubladores', acompanhamento.listaDubladoresSeguidos().length)) {
      ui.avisar(avisoLimiteDubladores(plano.plano.value))
      return null
    }
    const agora = acompanhamento.alternarSeguirDublador(pessoa)
    ui.avisar(agora
      ? `Seguindo ${pessoa.nome} ✓ — título novo com essa voz aparece em Avisos`
      : `Deixou de seguir ${pessoa.nome}`)
    return agora
  }

  return { seguindo, alternar }
}
