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
import { computed, ref } from 'vue'
import { useContaStore } from '@/stores/conta'
import { aplicarMatriz, atingiuLimite, limiteDe, planoQueLibera, pode as podeNoPlano } from '@/utils/planos'

/*
 * A matriz mora num módulo (utils/planos.js), que é puro e não conhece o Vue. Para a tela
 * acompanhar quando ela chega do Firestore — ou quando o admin acaba de salvar —, cada troca
 * bumpa este contador, e as funções abaixo o LEEM ao responder. É isso que põe a matriz nas
 * dependências de qualquer computed que pergunte `pode(...)`.
 */
const versao = ref(0)
// a matriz da abertura já chegou (ou falhou e ficou o padrão): só aí o selo sabe o que mostrar
const matrizPronta = ref(false)

export function definirMatrizDePlanos(bruta) {
  aplicarMatriz(bruta)
  versao.value += 1
  matrizPronta.value = true
}

export function usePlano() {
  const conta = useContaStore()
  const plano = computed(() => conta.plano) // null enquanto a conta carrega (stores/conta.js)
  // já dá para dizer o que a pessoa pode: a conta conferida e a matriz lida. Antes disso, nada de
  // selo nem de trava visível (senão pisca na abertura para quem assina)
  const pronto = computed(() => conta.plano !== null && matrizPronta.value)

  // `versao.value` é lido de propósito antes de cada resposta: é a dependência reativa
  return {
    plano,
    pode: (recurso) => (versao.value, podeNoPlano(plano.value, recurso)),
    limite: (chave) => (versao.value, limiteDe(plano.value, chave)),
    atingiu: (chave, quantidade) => (versao.value, atingiuLimite(plano.value, chave, quantidade)),
    exige: (recurso) => (versao.value, planoQueLibera(recurso)),
    versao,
    pronto,
  }
}
