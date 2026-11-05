/*
 * "Você quis dizer…?" (utils/sugestaoBusca.js): quando a busca volta vazia, os títulos populares
 * parecidos com o que foi digitado (ou falado). A lista (/dados/titulos-populares.json, ~100 KB com
 * gzip, montada na publicação) e o índice só são buscados na primeira busca vazia da sessão; sem
 * a lista (fora do ar, ou no ambiente local sem ela), simplesmente não há sugestão.
 *
 *   const sugestoes = useSugestaoBusca(consulta, vazia)   // ref([{ nome, tipo, id }])
 */
import { ref, watch } from 'vue'

let indice = null // da sessão: todos os usos compartilham

async function carregarIndice() {
  indice ||= (async () => {
    const [{ criarIndiceSugestoes }, resposta] = await Promise.all([
      import('@/utils/sugestaoBusca'),
      fetch('/dados/titulos-populares.json'),
    ])
    if (!resposta.ok) throw new Error(`lista de títulos: ${resposta.status}`)
    return criarIndiceSugestoes(await resposta.json())
  })().catch((erro) => { indice = null; throw erro })
  return indice
}

export function useSugestaoBusca(consulta, vazia) {
  const sugestoes = ref([])
  let vez = 0
  watch([consulta, vazia], async ([texto, semResultado]) => {
    const minha = ++vez
    sugestoes.value = []
    if (!semResultado || !texto) return
    try {
      const [{ sugerirTitulos }, atual] = await Promise.all([import('@/utils/sugestaoBusca'), carregarIndice()])
      if (minha === vez) sugestoes.value = sugerirTitulos(atual, texto)
    } catch {
      /* sem a lista: sem sugestão */
    }
  }, { immediate: true })
  return sugestoes
}
