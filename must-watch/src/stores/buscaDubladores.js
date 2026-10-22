import { defineStore } from 'pinia'
import { useDubladoresStore } from '@/stores/dubladores'

/*
 * Busca de dubladores por nome (tela de Busca e Ctrl+K do admin). Usa a MESMA lista da tela de
 * Dubladores (stores/dubladores.js, índice indices/dubladoresBusca guardado por 1 dia): antes cada
 * uma baixava e guardava a sua cópia (~420 KB cada, 2 leituras por dia). A busca roda no aparelho,
 * com tolerância a erro de digitação (utils/buscaNomes.js, carregado só na primeira busca).
 */
const CHAVES_ANTIGAS = ['mustwatch:busca-dubladores', 'mustwatch:busca-dubladores-atualizado']

export const useBuscaDubladoresStore = defineStore('buscaDubladores', () => {
  const dubladores = useDubladoresStore()
  let indice = null
  let daLista = null // a lista de onde o índice saiu (refaz quando ela muda)

  // a cópia antiga desta store sai do aparelho (libera ~420 KB do armazenamento)
  try { CHAVES_ANTIGAS.forEach((c) => localStorage.removeItem(c)) } catch { /* sem armazenamento */ }

  async function carregar() {
    const lista = await dubladores.carregar()
    if (lista !== daLista || !indice) {
      const { criarBuscaDeNomes } = await import('@/utils/buscaNomes')
      indice = criarBuscaDeNomes(lista)
      daLista = lista
    }
    return indice
  }

  // erro de digitação, começo do nome e sem acento; quem tem mais títulos sobe no empate
  async function buscar(texto, max = 12) {
    if (String(texto || '').trim().length < 2) return []
    const [{ buscarNomes }, atual] = await Promise.all([import('@/utils/buscaNomes'), carregar()])
    return buscarNomes(atual, texto, max)
  }

  return { carregar, buscar }
})
