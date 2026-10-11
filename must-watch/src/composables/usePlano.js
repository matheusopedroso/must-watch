/*
 * O plano da conta, pronto para usar na tela.
 *
 *   const { plano, pode, limite, atingiu, exige } = usePlano()
 *   <button :disabled="!pode('cores')">…</button>
 *   <SeloPlano v-if="!pode('cores')" recurso="cores" />
 *
 * Quem decide o que cada plano libera é utils/planos.js — aqui só se lê. Nenhum componente
 * deve comparar plano com string ('gratis', 'pro'): some com a tabela e o gate vira sorte.
 */
import { computed } from 'vue'
import { useContaStore } from '@/stores/conta'
import { atingiuLimite, limiteDe, planoQueLibera, pode as podeNoPlano } from '@/utils/planos'

export function usePlano() {
  const conta = useContaStore()
  const plano = computed(() => conta.plano)

  return {
    plano,
    pode: (recurso) => podeNoPlano(plano.value, recurso),
    limite: (chave) => limiteDe(plano.value, chave),
    atingiu: (chave, quantidade) => atingiuLimite(plano.value, chave, quantidade),
    exige: (recurso) => planoQueLibera(recurso),
  }
}
