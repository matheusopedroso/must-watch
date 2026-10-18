/*
 * Trocar o foco (utils/foco.js) de um jeito só, no passo das boas-vindas e em Perfil → Conteúdo:
 * grava config.foco e rearruma a Início para ele (as seções desligadas e as listas promovidas
 * continuam como estavam). Tudo vai com a conta pelo sync da config.
 * `foco` é '' enquanto a pessoa não escolheu (nenhuma opção aparece marcada).
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import { avisoDoFoco, focoEscolhido, focoValido, homeDoFoco } from '@/utils/foco'

export function useFoco() {
  const config = useConfigStore()
  const foco = computed({
    get: () => focoEscolhido(config.foco),
    set: (novo) => {
      const valido = focoValido(novo)
      if (valido === config.foco) return
      config.foco = valido
      config.home = homeDoFoco(valido, config.home)
    },
  })
  return { foco, aviso: () => avisoDoFoco(foco.value) }
}
