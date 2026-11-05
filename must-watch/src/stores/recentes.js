import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'

/*
 * Recentes da Busca, só neste aparelho:
 *  - buscas: últimos termos que trouxeram resultado (até 8);
 *  - titulos: últimos títulos abertos de qualquer lugar do app (até 10);
 *  - pessoas: últimos dubladores, atores e diretores abertos (até 10).
 * Aparecem na Busca: na lista do campo (com foco) e, com o campo vazio, nas faixas
 * "Abertos por último" (views/BuscaView.vue), para voltar a algo com um toque.
 */
const MAX_BUSCAS = 8
const MAX_TITULOS = 10
const MAX_PESSOAS = 10

export const useRecentesStore = defineStore('recentes', () => {
  const buscas = useLocalStorage('mustwatch:buscas-recentes', [], { onError: () => {} })
  const titulos = useLocalStorage('mustwatch:titulos-recentes', [], { onError: () => {} })
  const pessoas = useLocalStorage('mustwatch:pessoas-recentes', [], { onError: () => {} })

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
  /* pessoa: { id, nome, foto, papel ('ator' | 'diretor'), rotulo ('Dublador', 'Ator'…) } */
  function lembrarPessoa(pessoa) {
    if (!pessoa?.id || !pessoa.nome) return
    const item = { id: pessoa.id, nome: pessoa.nome, foto: pessoa.foto || null, papel: pessoa.papel || 'ator', rotulo: pessoa.rotulo || '' }
    pessoas.value = [item, ...pessoas.value.filter((p) => String(p.id) !== String(item.id))].slice(0, MAX_PESSOAS)
  }
  const esquecerBusca = (termo) => { buscas.value = buscas.value.filter((b) => b !== termo) }
  function limpar() {
    buscas.value = []
    titulos.value = []
    pessoas.value = []
  }

  return { buscas, titulos, pessoas, lembrarBusca, lembrarTitulo, lembrarPessoa, esquecerBusca, limpar }
})
