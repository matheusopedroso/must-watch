/*
 * Sair da conta Google, com a confirmação e o aviso de sempre.
 * Fica aqui porque dois lugares oferecem a ação — a linha "Sair" do Perfil e o menu da foto
 * no topo do PC — e um texto de confirmação diferente em cada um seria pior que o código
 * repetido.
 */
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

export function useSairDaConta() {
  const conta = useContaStore()
  const ui = useUiStore()

  return async function sair() {
    const ok = await ui.confirmar({
      grupo: 'Conta',
      titulo: 'Sair da conta?',
      mensagem: 'Seu histórico e suas listas continuam salvos na conta. Neste aparelho, eles saem da tela até você entrar de novo.',
      confirmar: 'Sair',
    })
    if (!ok) return false
    const saiu = await conta.sairGoogle()
    if (saiu) ui.avisar('Conta Google desconectada')
    return saiu
  }
}
