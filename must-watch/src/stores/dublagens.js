import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import { carregarDublagensFirebase, salvarDublagemFirebase } from '@/services/firebase'

/*
 * Dubladores por obra: dados.value[chaveDaObra][atorId] = { id, nome, foto }
 * Cache local com TTL para não ler o Firestore a cada abertura da aba Elenco.
 */
export const useDublagensStore = defineStore('dublagens', () => {
  const dados = useLocalStorage('mustwatch:dublagens-cache', {})
  const atualizados = useLocalStorage('mustwatch:dublagens-cache-atualizado', {})
  const TTL = 30 * 60 * 1000

  async function carregar(chave, forcar = false) {
    if (!chave) return {}
    const valido = dados.value?.[chave]
      && Date.now() - Number(atualizados.value?.[chave] || 0) < TTL
    if (valido && !forcar) return dados.value[chave]

    try {
      const atores = await carregarDublagensFirebase(chave)
      dados.value = { ...dados.value, [chave]: atores }
      atualizados.value = { ...atualizados.value, [chave]: Date.now() }
      return atores
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar as dublagens:', erro)
      return dados.value?.[chave] || {}
    }
  }

  function dubladorDe(chave, atorId) {
    if (!chave || !atorId) return null
    return dados.value?.[chave]?.[String(atorId)] || null
  }

  // dublador = { id?, nome, foto? } para definir, ou null para remover
  async function definir(chave, atorId, dublador) {
    if (!chave || !atorId) return false
    try {
      const ok = await salvarDublagemFirebase(chave, atorId, dublador)
      if (!ok) return false
      const atores = { ...(dados.value?.[chave] || {}) }
      if (dublador) atores[String(atorId)] = { id: dublador.id || null, nome: dublador.nome, foto: dublador.foto || null }
      else delete atores[String(atorId)]
      dados.value = { ...dados.value, [chave]: atores }
      atualizados.value = { ...atualizados.value, [chave]: Date.now() }
      return true
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar o dublador:', erro)
      return false
    }
  }

  return { dados, carregar, dubladorDe, definir }
})
