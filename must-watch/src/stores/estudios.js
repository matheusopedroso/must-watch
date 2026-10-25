import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useContaStore } from '@/stores/conta'
import { carregarEstudiosFirebase, carregarObrasDoEstudioFirebase, salvarEstudioFirebase, salvarDadosEstudioFirebase, definirEstudioDesativadoFirebase, definirLogoEstudioFirebase, renomearEstudioFirebase, transferirDublagensEstudioFirebase, slugEstudio, limparNomeEstudio } from '@/services/firebase/estudios'
import { ehFotoDaWiki } from '@/utils/fotoDaWiki'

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
    // editor: o estúdio novo é criado pelo servidor junto com a dublagem (functions/editores.js)
    if (!useContaStore().usuario?.admin) {
      const id = slugEstudio(nome)
      return id ? { id, nome: limparNomeEstudio(nome) || nome } : null
    }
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
  const resumo = (e) => ({
    id: e.id, nome: e.nome, desativado: e.desativado === true,
    logo: e.logo || '', localizacao: e.localizacao || '', fundacao: e.fundacao || '',
    situacao: e.situacao === 'encerrado' ? 'encerrado' : 'ativo',
  })
  function atualizarNaLista(estudo, idAnterior = estudo.id) {
    itens.value = [...itens.value.filter((e) => e.id !== idAnterior && e.id !== estudo.id), resumo(estudo)]
  }

  async function carregarObras(id) {
    const resultado = await carregarObrasDoEstudioFirebase(id)
    const atual = itens.value.find((e) => e.id === resultado?.estudo?.id)
    if (resultado?.estudo && atual && ['nome', 'logo', 'localizacao', 'fundacao', 'situacao'].some((c) => (atual[c] || '') !== (resultado.estudo[c] || ''))) atualizarNaLista(resultado.estudo)
    return resultado
  }

  /*
   * Logo da Dublagem Wiki vira cópia nossa no Storage (estudios/{slug}.webp) antes de salvar, para
   * não sumir se a wiki apagar o arquivo. Se a cópia falhar, fica o link da wiki (a migração em
   * Admin → Sistema pega depois). → o link a usar.
   */
  async function logoProprio(id, logo) {
    if (!ehFotoDaWiki(logo)) return logo
    try {
      const { copiarLogoDaWikiFirebase } = await import('@/services/firebase/imagens')
      return (await copiarLogoDaWikiFirebase(id, logo)) || logo
    } catch (erro) {
      console.warn('[Must Watch] Não deu para copiar o logo da wiki; fica o link original:', erro?.message || erro)
      return logo
    }
  }

  /* migração (Admin → Sistema): copia e grava só o logo. true = saiu da wiki */
  async function copiarLogoDaWiki(estudio) {
    const logo = await logoProprio(estudio.id, estudio.logo)
    if (logo === estudio.logo) return false
    if (!(await definirLogoEstudioFirebase(estudio, logo))) return false
    itens.value = itens.value.map((e) => (e.id === estudio.id ? { ...e, logo } : e))
    return true
  }

  async function salvarEdicao(idAtual, dados) {
    // o arquivo leva o slug do nome salvo (o id muda junto quando o nome muda)
    const slug = slugEstudio(limparNomeEstudio(dados?.nome)) || idAtual
    if (ehFotoDaWiki(dados?.logo)) dados = { ...dados, logo: await logoProprio(slug, dados.logo) }
    const resultado = await salvarDadosEstudioFirebase(idAtual, dados)
    if (resultado) atualizarNaLista(resultado, idAtual)
    return resultado
  }

  async function renomear(idAtual, nomeAtual, nomeNovo) {
    const resultado = await renomearEstudioFirebase(idAtual, nomeAtual, nomeNovo)
    if (resultado) atualizarNaLista(resultado, idAtual)
    return resultado
  }

  async function transferir(origem, destinoNome, opcoes = {}) {
    const resultado = await transferirDublagensEstudioFirebase(origem.id, origem.nome, destinoNome, opcoes)
    if (!resultado) return null
    useDublagensStore().esquecer(resultado.obras) // cache local das obras alteradas
    if (!itens.value.some((e) => e.id === resultado.destino.id)) itens.value = [...itens.value, resumo(resultado.destino)]
    if (opcoes.desativarOrigem) {
      itens.value = itens.value.map((e) => (e.id === origem.id ? { ...e, desativado: true } : e))
    }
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
    copiarLogoDaWiki,
    ordenados,
    carregar,
    existente,
    adicionar,
    carregarObras,
    salvarEdicao,
    renomear,
    definirDesativado,
    transferir,
  }
})
