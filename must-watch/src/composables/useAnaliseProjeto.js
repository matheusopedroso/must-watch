/*
 * O resto da Admin → Análise (functions/analiseProjeto.js): as funções (chamadas, erros, tempo de
 * resposta e tempo cobrado), os erros mais repetidos e o Storage. Lê ao montar e no atualizar().
 * Contas: utils/analiseProjeto.js.
 */
import { onMounted, ref, shallowRef } from 'vue'
import { lerAnaliseProjeto } from '@/repositorios/consumoFirestore'

export function useAnaliseProjeto() {
  const dados = shallowRef(null) // { funcoes, erros, storage, ate }
  const carregando = ref(false)
  const erro = ref('')

  async function atualizar() {
    if (carregando.value) return
    carregando.value = true
    erro.value = ''
    try {
      dados.value = await lerAnaliseProjeto()
    } catch (e) {
      erro.value = e?.message || 'Não deu para ler a análise agora.'
    } finally {
      carregando.value = false
    }
  }
  onMounted(atualizar)

  return { dados, carregando, erro, atualizar }
}
