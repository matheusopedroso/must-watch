/*
 * Os tópicos do DubLanet de um título (utils/indiceDublanet.js → topicosDoTitulo), para o admin:
 *   const { topicos, procurar } = useTopicosDublanet(midia)
 *   procurar()  // lê o índice (1 vez por sessão) e preenche topicos: [{ tid, titulo, versao }]
 * Sem índice montado ainda, ou se a leitura falhar: lista vazia (o "Buscar no DubLanet" continua).
 */
import { ref } from 'vue'
import { topicosDoTitulo } from '@/utils/indiceDublanet'

export function useTopicosDublanet(midia) {
  const topicos = ref([])
  const procurando = ref(false)
  let feito = ''

  async function procurar() {
    const m = midia.value
    if (!m?.chave || feito === m.chave || procurando.value) return
    procurando.value = true
    try {
      const { carregarIndiceDublanet } = await import('@/repositorios/indiceDublanet')
      const entradas = await carregarIndiceDublanet()
      topicos.value = topicosDoTitulo(entradas, { titulo: m.titulo, tituloOriginal: m.tituloOriginal, ano: m.data || m.ano, tipo: m.tipo })
      feito = m.chave
    } catch (erro) {
      console.warn('[Must Watch] Índice do DubLanet indisponível:', erro?.message || erro)
      topicos.value = []
    } finally {
      procurando.value = false
    }
  }

  return { topicos, procurando, procurar }
}
