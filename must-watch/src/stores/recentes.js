import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'

/*
 * Recentes da Busca, só neste aparelho:
 *  - buscas: últimos termos que trouxeram resultado (até 8);
 *  - titulos: últimos títulos abertos de qualquer lugar do app (até 10).
 * Aparecem na Busca com o campo vazio, para voltar a algo com um toque.
 */
const MAX_BUSCAS = 8
const MAX_TITULOS = 10

export const useRecentesStore = defineStore('recentes', () => {
  const buscas = useLocalStorage('mustwatch:buscas-recentes', [], { onError: () => {} })
  const titulos = useLocalStorage('mustwatch:titulos-recentes', [], { onError: () => {} })

  function lembrarBusca(texto) {
    const termo = String(texto || '').trim()
    if (termo.length < 2) return
    const chave = termo.toLowerCase()
    buscas.value = [termo, ...buscas.value.filter((b) => b.toLowerCase() !== chave)].slice(0, MAX_BUSCAS)
  }
  function lembrarTitulo(midia) {
    if (!midia?.chave || !midia.titulo) return
    const item = { chave: midia.chave, tipo: midia.tipo, id: midia.id, titulo: midia.titulo, poster: midia.poster || null, ano: midia.ano || null }
    titulos.value = [item, ...titulos.value.filter((t) => t.chave !== item.chave)].slice(0, MAX_TITULOS)
  }
  const esquecerBusca = (termo) => { buscas.value = buscas.value.filter((b) => b !== termo) }
  function limpar() {
    buscas.value = []
    titulos.value = []
  }

  return { buscas, titulos, lembrarBusca, lembrarTitulo, esquecerBusca, limpar }
})
