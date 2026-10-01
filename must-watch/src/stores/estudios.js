import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import {
  carregarEstudiosFirebase,
  carregarObrasDoEstudioFirebase,
  salvarEstudioFirebase,
  salvarDadosEstudioFirebase,
  definirEstudioDesativadoFirebase,
  renomearEstudioFirebase,
  slugEstudio,
} from '@/services/firebase'

export const useEstudiosStore = defineStore('estudios', () => {
  const itens = useLocalStorage('mustwatch:estudios-cache', [])
  const atualizado = useLocalStorage('mustwatch:estudios-cache-atualizado', 0)
  const TTL = 24 * 60 * 60 * 1000
  let carregando = null

  const ordenados = computed(() =>
    [...itens.value]
      .filter((e) => e?.desativado !== true)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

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

  // lista de estúdios (cache local) guarda só o essencial; o cadastro completo vem com a página
  const resumo = (e) => ({ id: e.id, nome: e.nome, desativado: e.desativado === true })
  function atualizarNaLista(estudo, idAnterior = estudo.id) {
    itens.value = [...itens.value.filter((e) => e.id !== idAnterior && e.id !== estudo.id), resumo(estudo)]
  }

  async function carregarObras(id) {
    const resultado = await carregarObrasDoEstudioFirebase(id)
    const atual = itens.value.find((e) => e.id === resultado?.estudo?.id)
    if (resultado?.estudo && atual && atual.nome !== resultado.estudo.nome) atualizarNaLista(resultado.estudo)
    return resultado
  }

  async function salvarEdicao(idAtual, dados) {
    const resultado = await salvarDadosEstudioFirebase(idAtual, dados)
    if (resultado) atualizarNaLista(resultado, idAtual)
    return resultado
  }

  async function renomear(idAtual, nomeAtual, nomeNovo) {
    const resultado = await renomearEstudioFirebase(idAtual, nomeAtual, nomeNovo)
    if (resultado) atualizarNaLista(resultado, idAtual)
    return resultado
  }

  async function definirDesativado(id, nome, desativado) {
    const ok = await definirEstudioDesativadoFirebase(id, nome, desativado)
    if (!ok) return false
    const idx = itens.value.findIndex((e) => e.id === id)
    if (idx >= 0) {
      const novos = [...itens.value]
      novos[idx] = { ...novos[idx], desativado: Boolean(desativado) }
      itens.value = novos
    }
    return true
  }

  return {
    itens,
    ordenados,
    carregar,
    existente,
    adicionar,
    carregarObras,
    salvarEdicao,
    renomear,
    definirDesativado,
  }
})
