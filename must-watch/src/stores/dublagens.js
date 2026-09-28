import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import { limparTemporadas } from '@/utils/temporadas'
import { carregarDublagensFirebase, carregarDublagensDoDubladorFirebase, carregarDubladoresDoAtorFirebase, salvarDublagemFirebase, salvarFonteDublagemFirebase } from '@/services/firebase'

/*
 * Dubladores por obra: dados.value[chaveDaObra][atorId] = { lista: [{ id, nome, foto, estudio }] }
 * Cache local com TTL para não ler o Firestore a cada abertura da aba Elenco.
 */

// Aceita o formato novo ({ lista }) e o antigo ({ id, nome, foto })
const listaDe = (valor) => {
  if (Array.isArray(valor?.lista)) return valor.lista.filter((d) => d?.nome)
  if (valor?.nome) return [{ id: valor.id || null, nome: valor.nome, foto: valor.foto || null, estudio: null, temporadas: [] }]
  return []
}

export const useDublagensStore = defineStore('dublagens', () => {
  const dados = useLocalStorage('mustwatch:dublagens-cache', {})
  const atualizados = useLocalStorage('mustwatch:dublagens-cache-atualizado', {})
  const fontes = useLocalStorage('mustwatch:dublagens-fontes', {})
  const TTL = 30 * 60 * 1000

  async function carregar(chave, forcar = false) {
    if (!chave) return {}
    const valido = dados.value?.[chave]
      && Date.now() - Number(atualizados.value?.[chave] || 0) < TTL
    if (valido && !forcar) return dados.value[chave]

    try {
      const { atores, fonte } = await carregarDublagensFirebase(chave)
      dados.value = { ...dados.value, [chave]: atores }
      fontes.value = { ...fontes.value, [chave]: fonte }
      atualizados.value = { ...atualizados.value, [chave]: Date.now() }
      return atores
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar as dublagens:', erro)
      return dados.value?.[chave] || {}
    }
  }

  const fonteDe = (chave) => (chave ? fontes.value?.[chave] || null : null)

  async function definirFonte(chave, fonte) {
    try {
      const ok = await salvarFonteDublagemFirebase(chave, fonte)
      if (ok) fontes.value = { ...fontes.value, [chave]: { nome: fonte.nome, url: fonte.url } }
      return ok
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar a fonte da dublagem:', erro)
      return false
    }
  }

  function dubladoresDe(chave, atorId) {
    if (!chave || !atorId) return []
    return listaDe(dados.value?.[chave]?.[String(atorId)])
  }

  // ator = { id, nome, foto, personagem } · obra = midia da página de detalhes
  // lista = [{ id?, nome, foto?, estudio? }] (vazia remove todos)
  async function definir(chave, ator, lista, obra = {}) {
    if (!chave || !ator?.id) return false
    const atorId = String(ator.id)
    const anteriores = dubladoresDe(chave, atorId)
    try {
      const ok = await salvarDublagemFirebase(chave, ator, lista, anteriores, obra)
      if (!ok) return false
      const atores = { ...(dados.value?.[chave] || {}) }
      const limpa = (lista || []).filter((d) => d?.nome).map((d) => ({
        id: d.id || null,
        nome: d.nome,
        foto: d.foto || null,
        estudio: d.estudio || null,
        temporadas: lista.length > 1 && obra.tipo === 'serie' ? limparTemporadas(d.temporadas) : [],
      }))
      if (limpa.length) atores[atorId] = { lista: limpa }
      else delete atores[atorId]
      dados.value = { ...dados.value, [chave]: atores }
      atualizados.value = { ...atualizados.value, [chave]: Date.now() }
      // as páginas dos dubladores envolvidos precisam recarregar
      for (const d of [...anteriores, ...limpa]) if (d.id) delete porDublador[d.id]
      delete porAtor[atorId]
      return true
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar os dubladores:', erro)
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

  // Quem já dublou um ator, obra por obra (cache em memória durante a sessão)
  const porAtor = {}
  async function dubladoresDoAtor(atorId) {
    if (!atorId) return []
    if (porAtor[atorId]) return porAtor[atorId]
    try {
      porAtor[atorId] = await carregarDubladoresDoAtorFirebase(atorId)
      return porAtor[atorId]
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar os dubladores do ator:', erro)
      return []
    }
  }

  return { dados, carregar, dubladoresDe, definir, obrasDublada, dubladoresDoAtor, fonteDe, definirFonte }
})
