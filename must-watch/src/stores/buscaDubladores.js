import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import { carregarIndiceBuscaDubladoresFirebase } from '@/services/firebase/pessoas'
import { normalizarBusca } from '@/composables/useListaPesquisavel'

/*
 * Busca de dubladores por nome (tela de Busca). Lê o índice indices/dubladoresBusca
 * (1 documento) e guarda no aparelho por 1 dia; a busca roda aqui, sem consulta.
 */
export const useBuscaDubladoresStore = defineStore('buscaDubladores', () => {
  const itens = useLocalStorage('mustwatch:busca-dubladores', [])
  const atualizado = useLocalStorage('mustwatch:busca-dubladores-atualizado', 0)
  const TTL = 24 * 60 * 60 * 1000
  let carregando = null

  async function carregar() {
    if (itens.value.length && Date.now() - Number(atualizado.value) < TTL) return itens.value
    if (carregando) return carregando
    carregando = carregarIndiceBuscaDubladoresFirebase()
      .then((lista) => {
        if (lista.length) {
          itens.value = lista.map((d) => ({ ...d, chave: normalizarBusca(d.nome) }))
          atualizado.value = Date.now()
        }
        return itens.value
      })
      .catch(() => itens.value)
      .finally(() => { carregando = null })
    return carregando
  }

  // todas as palavras digitadas precisam aparecer no nome; quem tem mais títulos primeiro
  async function buscar(texto, max = 12) {
    const palavras = normalizarBusca(texto).split(/\s+/).filter(Boolean)
    if (!palavras.length) return []
    const lista = await carregar()
    return lista
      .filter((d) => palavras.every((p) => d.chave.includes(p)))
      .sort((a, b) => (b.obras || 0) - (a.obras || 0))
      .slice(0, max)
  }

  return { carregar, buscar }
})
