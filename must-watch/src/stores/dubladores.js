import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { listarDubladoresFirebase } from '@/services/firebase'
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

  const ordenados = computed(() => [...itens.value].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

  async function carregar(forcar = false) {
    if (!forcar && itens.value.length && Date.now() - Number(atualizado.value) < TTL) return itens.value
    if (carregando) return carregando
    carregando = (async () => {
      try {
        itens.value = await listarDubladoresFirebase()
        atualizado.value = Date.now()
      } catch (erro) {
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

  return { itens, ordenados, carregar, excluir, atualizar }
})
