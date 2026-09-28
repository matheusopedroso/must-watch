import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import { carregarDublagensFirebase, carregarDublagensDoDubladorFirebase, salvarDublagemFirebase } from '@/services/firebase'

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

  // ator = { id, nome, foto, personagem } · obra = midia da página de detalhes
  // dublador = { id?, nome, foto? } para definir, ou null para remover
  async function definir(chave, ator, dublador, obra = {}) {
    if (!chave || !ator?.id) return false
    const atorId = String(ator.id)
    const anterior = dados.value?.[chave]?.[atorId] || null
    try {
      const ok = await salvarDublagemFirebase(chave, ator, dublador, anterior, obra)
      if (!ok) return false
      const atores = { ...(dados.value?.[chave] || {}) }
      if (dublador) atores[atorId] = { id: dublador.id || null, nome: dublador.nome, foto: dublador.foto || null }
      else delete atores[atorId]
      dados.value = { ...dados.value, [chave]: atores }
      atualizados.value = { ...atualizados.value, [chave]: Date.now() }
      // a página dos dubladores envolvidos precisa recarregar
      if (anterior?.id) delete porDublador[anterior.id]
      if (dublador?.id) delete porDublador[dublador.id]
      return true
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar o dublador:', erro)
      return false
    }
  }

  // Obras que uma pessoa dublou (cache em memória durante a sessão)
  const porDublador = {}
  async function obrasDublada(dubladorId) {
    if (!dubladorId) return []
    if (porDublador[dubladorId]) return porDublador[dubladorId]
    try {
      porDublador[dubladorId] = await carregarDublagensDoDubladorFirebase(dubladorId)
      return porDublador[dubladorId]
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar as dublagens da pessoa:', erro)
      return []
    }
  }

  return { dados, carregar, dubladorDe, definir, obrasDublada }
})
