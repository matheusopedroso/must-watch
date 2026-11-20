/*
 * O consumo do Firestore do projeto inteiro (functions/consumoFirestore.js, pelo Cloud Monitoring:
 * não gasta leitura do banco), pronto para as telas: o resumo da cota (Visão geral e Análise) e o
 * detalhe da Análise (as horas, o mês e quem pede a prévia das páginas).
 * Lê ao montar e no atualizar(). Contas: utils/consumoFirestore.js.
 */
import { onMounted, ref, shallowRef } from 'vue'
import { lerConsumoFirestore } from '@/repositorios/consumoFirestore'
import { inicioDoMesDaCota, leiturasPorHora, resumoDoConsumo } from '@/utils/consumoFirestore'

// detalhe: quem pede as páginas também (a Análise); sem ele, só a cota (a Visão geral)
export function useConsumoFirestore({ detalhe = false } = {}) {
  const resumo = shallowRef(null) // { hoje, mes, porDia } (utils/consumoFirestore.js → resumoDoConsumo)
  const horas = shallowRef({ leituras: [], gravacoes: [] }) // as últimas 24 h, hora a hora
  const previa = shallowRef(null) // quem pede a prévia das páginas, quais páginas e de onde (a última hora)
  const carregando = ref(false)
  const erro = ref('')
  const lidoEm = ref(0)

  async function atualizar() {
    if (carregando.value) return
    carregando.value = true
    erro.value = ''
    try {
      const agora = Date.now()
      const pontos = await lerConsumoFirestore(inicioDoMesDaCota(agora), { detalhe })
      const ate = pontos?.ate || agora
      resumo.value = resumoDoConsumo(pontos, ate)
      horas.value = { leituras: leiturasPorHora(pontos?.leituras, ate), gravacoes: leiturasPorHora(pontos?.gravacoes, ate) }
      previa.value = pontos?.previa || null
      lidoEm.value = agora
    } catch (e) {
      erro.value = e?.message || 'Não deu para ler o consumo agora.'
    } finally {
      carregando.value = false
    }
  }
  onMounted(atualizar)

  return { resumo, horas, previa, carregando, erro, lidoEm, atualizar }
}
