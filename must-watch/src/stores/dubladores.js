import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { listarDubladoresFirebase, carregarIndiceBuscaDubladoresFirebase } from '@/services/firebase/pessoas'
import { useDublagensStore } from '@/stores/dublagens'

/*
 * Lista de todos os dubladores (tela /dubladores).
 * Cache de 1 dia no aparelho, igual à de estúdios; "atualizar" força a leitura.
 */
export const useDubladoresStore = defineStore('dubladores', () => {
  const itens = useLocalStorage('mustwatch:dubladores-cache', [])
  const atualizado = useLocalStorage('mustwatch:dubladores-cache-atualizado', 0)
  const TTL = 24 * 60 * 60 * 1000
  let carregando = null
  let falhou = false // nesta sessão: não tenta de novo a cada componente que pede (só com forcar)

  const ordenados = computed(() => [...itens.value].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

  async function carregar(forcar = false) {
    if (!forcar && itens.value.length && Date.now() - Number(atualizado.value) < TTL) return itens.value
    if (!forcar && falhou) return itens.value
    if (carregando) return carregando
    carregando = (async () => {
      try {
        // índice pronto (1 leitura); sem ele (ainda não gerado), lê a coleção como antes
        const doIndice = await carregarIndiceBuscaDubladoresFirebase().catch(() => [])
        itens.value = doIndice.length ? doIndice : await listarDubladoresFirebase()
        atualizado.value = Date.now()
        falhou = false
      } catch (erro) {
        falhou = true
        console.warn('[Must Watch] Não foi possível carregar os dubladores:', erro)
      } finally {
        carregando = null
      }
      return itens.value
    })()
    return carregando
  }

  // Admin: tira o dublador de todas as obras e da lista. Devolve { obras } ou null.
  async function excluir(id) {
    const resultado = await useDublagensStore().excluirDublador(id)
    if (resultado) itens.value = itens.value.filter((d) => d.id !== String(id))
    return resultado
  }

  // depois de sincronizar com o TMDB: nome e foto novos no cartão
  function atualizar(id, dados) {
    itens.value = itens.value.map((d) => (d.id === String(id) ? { ...d, ...dados } : d))
  }

  // "Não é dublador": o ator sai da lista; os títulos dele passam para a pessoa do app
  // com o mesmo nome (se ela já estava na lista, a contagem atualiza no próximo "atualizar")
  function trocarPorPessoaDoApp(atorId, destinoId, nome) {
    const ator = itens.value.find((d) => d.id === String(atorId))
    const resto = itens.value.filter((d) => d.id !== String(atorId))
    const jaExiste = resto.some((d) => d.id === destinoId)
    itens.value = ator && destinoId && !jaExiste
      ? [...resto, { ...ator, id: destinoId, nome, foto: null }]
      : resto
  }

  return { itens, ordenados, carregar, excluir, atualizar, trocarPorPessoaDoApp }
})
