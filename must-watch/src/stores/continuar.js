/*
  Títulos que a pessoa tirou do "Continuar assistindo".
  Guarda o momento em que foi removido: se depois disso você assistir algo
  novo daquele título (um episódio, por exemplo), ele volta a aparecer.
*/
import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'

export const useContinuarStore = defineStore('continuar', () => {
  const ocultos = useLocalStorage('mustwatch:continuar-ocultos', {}) // chave -> quando foi removido

  function ocultar(chave) {
    ocultos.value = { ...ocultos.value, [chave]: Date.now() }
  }
  function mostrar(chave) {
    const copia = { ...ocultos.value }
    delete copia[chave]
    ocultos.value = copia
  }
  /* oculto se foi removido depois da última vez que você assistiu */
  const estaOculto = (chave, ultimaVez) => {
    const removidoEm = Number(ocultos.value[chave] || 0)
    return removidoEm > 0 && removidoEm >= Number(ultimaVez || 0)
  }

  return { ocultos, ocultar, mostrar, estaOculto }
})
