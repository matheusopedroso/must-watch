/* "Quero ver" + listas criadas pelo usuário (filmes e séries misturados) */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { entradaDe } from '@/utils/midia'

const novoId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export const useListasStore = defineStore('listas', () => {
  const queroVer = useLocalStorage('mustwatch:quero-ver', [])
  /* cada lista: { id, nome, criada, itens: [entradas] } */
  const listas = useLocalStorage('mustwatch:listas', [])

  /* ── Quero ver ── */
  const chavesQueroVer = computed(() => new Set(queroVer.value.map((i) => i.chave)))
  const estaEmQueroVer = (chave) => chavesQueroVer.value.has(chave)

  /* adiciona ou tira — devolve true se ficou na lista */
  function alternarQueroVer(midia) {
    if (estaEmQueroVer(midia.chave)) {
      queroVer.value = queroVer.value.filter((i) => i.chave !== midia.chave)
      return false
    }
    queroVer.value = [entradaDe(midia), ...queroVer.value]
    return true
  }
  function removerDeQueroVer(chave) {
    queroVer.value = queroVer.value.filter((i) => i.chave !== chave)
  }

  /* ── listas personalizadas ── */
  const listaPorId = (id) => listas.value.find((l) => l.id === id) ?? null

  function nomeExiste(nome, ignorarId = null) {
    const n = nome.trim().toLowerCase()
    return (
      n === 'quero ver' ||
      listas.value.some((l) => l.id !== ignorarId && l.nome.trim().toLowerCase() === n)
    )
  }

  /* devolve { lista } ou { erro } */
  function criarLista(nome) {
    const limpo = nome.trim().slice(0, 40)
    if (!limpo) return { erro: 'Escreva um nome para a lista.' }
    if (nomeExiste(limpo)) return { erro: 'Você já tem uma lista com esse nome.' }
    const lista = { id: novoId(), nome: limpo, criada: Date.now(), itens: [] }
    listas.value = [lista, ...listas.value]
    return { lista }
  }
  function renomearLista(id, nome) {
    const limpo = nome.trim().slice(0, 40)
    if (!limpo) return { erro: 'Escreva um nome para a lista.' }
    if (nomeExiste(limpo, id)) return { erro: 'Você já tem uma lista com esse nome.' }
    listas.value = listas.value.map((l) => (l.id === id ? { ...l, nome: limpo } : l))
    return {}
  }
  function excluirLista(id) {
    listas.value = listas.value.filter((l) => l.id !== id)
  }

  const estaNaLista = (id, chave) => Boolean(listaPorId(id)?.itens.some((i) => i.chave === chave))

  /* adiciona ou tira — devolve true se ficou na lista */
  function alternarNaLista(id, midia) {
    const dentro = estaNaLista(id, midia.chave)
    listas.value = listas.value.map((l) => {
      if (l.id !== id) return l
      const itens = dentro
        ? l.itens.filter((i) => i.chave !== midia.chave)
        : [entradaDe(midia), ...l.itens]
      return { ...l, itens }
    })
    return !dentro
  }
  function removerDaLista(id, chave) {
    listas.value = listas.value.map((l) =>
      l.id === id ? { ...l, itens: l.itens.filter((i) => i.chave !== chave) } : l,
    )
  }

  /* chaves que estão em pelo menos uma lista criada (para acender o ícone de lista) */
  const chavesEmListas = computed(
    () => new Set(listas.value.flatMap((l) => l.itens.map((i) => i.chave))),
  )
  const estaEmAlgumaLista = (chave) => chavesEmListas.value.has(chave)

  /* quando os detalhes completos chegam, completa as entradas salvas (pôster, nota, gênero...) */
  function atualizarComDetalhes(midia) {
    const completar = (i) =>
      i.chave === midia.chave
        ? {
            ...i,
            poster: midia.poster ?? i.poster,
            nota: midia.notaImdb ?? midia.nota ?? i.nota,
            imdb: midia.imdb ?? i.imdb,
            genero: midia.generos?.[0] ?? i.genero,
          }
        : i
    if (estaEmQueroVer(midia.chave)) queroVer.value = queroVer.value.map(completar)
    if (estaEmAlgumaLista(midia.chave))
      listas.value = listas.value.map((l) => ({ ...l, itens: l.itens.map(completar) }))
  }

  return {
    queroVer,
    listas,
    estaEmQueroVer,
    alternarQueroVer,
    removerDeQueroVer,
    listaPorId,
    nomeExiste,
    criarLista,
    renomearLista,
    excluirLista,
    estaNaLista,
    alternarNaLista,
    removerDaLista,
    estaEmAlgumaLista,
    atualizarComDetalhes,
  }
})
