import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { carregarEstudiosFirebase, salvarEstudioFirebase, slugEstudio } from '@/services/firebase'

/* Lista de estúdios de dublagem, com cache local de 1 dia */
export const useEstudiosStore = defineStore('estudios', () => {
  const itens = useLocalStorage('mustwatch:estudios-cache', [])
  const atualizado = useLocalStorage('mustwatch:estudios-cache-atualizado', 0)
  const TTL = 24 * 60 * 60 * 1000
  let carregando = null

  const ordenados = computed(() =>
    [...itens.value].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

  async function carregar(forcar = false) {
    if (!forcar && itens.value.length && Date.now() - Number(atualizado.value) < TTL) return itens.value
    if (carregando) return carregando
    carregando = (async () => {
      try {
        itens.value = await carregarEstudiosFirebase()
        atualizado.value = Date.now()
      } catch (erro) {
        console.warn('[Must Watch] Não foi possível carregar os estúdios:', erro)
      } finally {
        carregando = null
      }
      return itens.value
    })()
    return carregando
  }

  function existente(nome) {
    const id = slugEstudio(nome)
    return id ? itens.value.find((e) => e.id === id) || null : null
  }

  async function adicionar(nome) {
    const ja = existente(nome)
    if (ja) return ja
    try {
      const novo = await salvarEstudioFirebase(nome)
      if (novo) itens.value = [...itens.value, novo]
      return novo
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível adicionar o estúdio:', erro)
      return null
    }
  }

  return { itens, ordenados, carregar, existente, adicionar }
})
