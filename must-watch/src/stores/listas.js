/*
 * "Quero ver" + listas criadas pelo usuário (filmes e séries misturados). A store guarda no
 * aparelho e faz as ações; quem fala com o Firestore é stores/sincroniaListas.js, e as regras
 * puras ficam em utils/listas.js. A capa da lista: utils/capaLista.js.
 */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { aoFaltarEspaco } from '@/utils/armazenamento'
import { completarArteDaCapa, definirCapa } from '@/utils/capaLista'
import {
  acrescentarSemRepetir, alternarItem, completarEntradas, devolverNaPosicao, nomeExisteEm, novoIdDeLista, tirarComPosicao, validarNomeDeLista,
} from '@/utils/listas'
import { criarSincroniaListas } from '@/stores/sincroniaListas'
import { useConfigStore } from './config'
import { useContaStore } from './conta'

/* o nome que vai na cópia pública da lista: o escolhido em "Editar perfil" (vazio = o do Google) */
function identidade() {
  const perfil = useConfigStore().perfil
  const nome = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return nome ? { nome } : null
}

export const useListasStore = defineStore('listas', () => {
  const queroVer = useLocalStorage('mustwatch:quero-ver', [], { onError: aoFaltarEspaco('mustwatch:quero-ver', () => queroVer.value) })
  /* cada lista: { id, nome, criada, publica?, capa?, capaArte?, itens: [entradas] }
     publica: a cópia em listasPublicas/{uid}_{id} vai junto em cada gravação (services/firebase/usuario.js) */
  const listas = useLocalStorage('mustwatch:listas', [], { onError: aoFaltarEspaco('mustwatch:listas', () => listas.value) })

  const sinc = criarSincroniaListas({ queroVer, listas, identidade })
  const gravar = sinc.gravar

  /* troca uma lista (pelo id) pelo que `mudar` devolver; a mesma lista = nada a gravar */
  function mudarLista(id, mudar) {
    let mudou = false
    listas.value = listas.value.map((l) => {
      if (l.id !== id) return l
      const nova = mudar(l)
      if (nova !== l) mudou = true
      return nova
    })
    if (mudou) gravar()
    return mudou
  }

  /* ── Quero ver ── */
  const chavesQueroVer = computed(() => new Set(queroVer.value.map((i) => i.chave)))
  const estaEmQueroVer = (chave) => chavesQueroVer.value.has(chave)

  /* adiciona ou tira — devolve true se ficou na lista */
  function alternarQueroVer(midia) {
    const ficou = !estaEmQueroVer(midia.chave)
    queroVer.value = alternarItem(queroVer.value, midia)
    gravar()
    return ficou
  }
  function removerDeQueroVer(chave) {
    queroVer.value = queroVer.value.filter((i) => i.chave !== chave)
    gravar()
  }
  /* tira guardando o lugar (→ { entrada, indice } ou null), para o "Desfazer" devolver nele */
  function tirarDoQueroVer(chave) {
    const { itens, saiu } = tirarComPosicao(queroVer.value, chave)
    if (!saiu) return null
    queroVer.value = itens
    gravar()
    return saiu
  }
  function devolverAoQueroVer(saiu) {
    const itens = devolverNaPosicao(queroVer.value, saiu)
    if (itens === queroVer.value) return
    queroVer.value = itens
    gravar()
  }

  /*
   * Vários de uma vez (importação), já no formato da lista (entradaDe): entram DEPOIS dos que
   * você pôs no app, na ordem recebida; quem já está fica onde está. Uma gravação só.
   * Devolve quantos entraram.
   */
  function adicionarVariosAoQueroVer(entradas) {
    const { itens, novas } = acrescentarSemRepetir(queroVer.value, entradas)
    if (!novas) return 0
    queroVer.value = itens
    gravar()
    return novas
  }

  /* ── listas personalizadas ── */
  const listaPorId = (id) => listas.value.find((l) => l.id === id) ?? null
  const nomeExiste = (nome, ignorarId = null) => nomeExisteEm(listas.value, nome, ignorarId)

  /* devolve { lista } ou { erro } — o teto de listas é do plano (utils/planos.js) */
  function criarLista(nome) {
    const r = validarNomeDeLista(nome, listas.value, { plano: useContaStore().plano })
    if (r.erro) return { erro: r.erro }
    const lista = { id: novoIdDeLista(), nome: r.nome, criada: Date.now(), itens: [] }
    listas.value = [lista, ...listas.value]
    gravar()
    return { lista }
  }
  function renomearLista(id, nome) {
    const r = validarNomeDeLista(nome, listas.value, { ignorarId: id })
    if (r.erro) return { erro: r.erro }
    listas.value = listas.value.map((l) => (l.id === id ? { ...l, nome: r.nome } : l))
    gravar()
    return {}
  }

  /*
   * Capa da lista: a chave do título que ocupa a capa inteira (null = mosaico automático) e,
   * junto, o pôster sem o nome da obra que o modal já baixou. Guardar a arte aqui é o que faz
   * a tela de Listas desenhar as capas sem consultar nada (utils/capaLista.js).
   */
  function definirCapaLista(id, chave, arte = null) {
    const lista = listaPorId(id)
    if (!lista) return null
    mudarLista(id, (l) => definirCapa(l, chave, arte))
    return listaPorId(id).capa || null
  }
  /* a arte sem o nome chegou do TMDB depois da escolha (ver ModalCapaLista.vue) */
  function completarArteDaCapaLista(id, chave, arte) {
    mudarLista(id, (l) => completarArteDaCapa(l, chave, arte))
  }

  /* o banner do topo da lista (ModalBannerLista.vue): o caminho de uma cena, ou null = automático */
  function definirBannerLista(id, cena = null) {
    mudarLista(id, (l) => {
      const { banner: _antigo, ...resto } = l
      return cena ? { ...resto, banner: String(cena) } : resto
    })
  }

  /* torna pública (link + Populares) ou volta a privada — devolve o novo estado */
  function alternarPublica(id) {
    const lista = listaPorId(id)
    if (!lista) return false
    mudarLista(id, (l) => ({ ...l, publica: !l.publica }))
    return !lista.publica
  }
  function excluirLista(id) {
    listas.value = listas.value.filter((l) => l.id !== id)
    gravar()
  }

  /* vários de uma vez numa lista criada (importação): como no Quero ver, uma gravação só */
  function adicionarVariosALista(id, entradas) {
    let novas = 0
    mudarLista(id, (l) => {
      const r = acrescentarSemRepetir(l.itens, entradas)
      novas = r.novas
      return r.novas ? { ...l, itens: r.itens } : l
    })
    return novas
  }

  const estaNaLista = (id, chave) => Boolean(listaPorId(id)?.itens.some((i) => i.chave === chave))

  /* adiciona ou tira — devolve true se ficou na lista */
  function alternarNaLista(id, midia) {
    const ficou = !estaNaLista(id, midia.chave)
    listas.value = listas.value.map((l) => (l.id === id ? { ...l, itens: alternarItem(l.itens, midia) } : l))
    gravar()
    return ficou
  }
  function removerDaLista(id, chave) {
    listas.value = listas.value.map((l) => (l.id === id ? { ...l, itens: l.itens.filter((i) => i.chave !== chave) } : l))
    gravar()
  }

  /* chaves que estão em pelo menos uma lista criada (para acender o ícone de lista) */
  const chavesEmListas = computed(() => new Set(listas.value.flatMap((l) => l.itens.map((i) => i.chave))))
  const estaEmAlgumaLista = (chave) => chavesEmListas.value.has(chave)

  /*
   * Quando os detalhes completos de um título chegam (toda vez que ele é aberto), completa as
   * entradas salvas dele (pôster, nota, gênero…). Só grava se alguma entrada mudou de verdade.
   */
  function atualizarComDetalhes(midia) {
    let mudou = false
    if (estaEmQueroVer(midia.chave)) {
      const novos = completarEntradas(queroVer.value, midia)
      if (novos !== queroVer.value) { queroVer.value = novos; mudou = true }
    }
    if (estaEmAlgumaLista(midia.chave)) {
      const novas = listas.value.map((l) => {
        const itens = completarEntradas(l.itens, midia)
        return itens === l.itens ? l : { ...l, itens }
      })
      if (novas.some((l, i) => l !== listas.value[i])) { listas.value = novas; mudou = true }
    }
    if (mudou) gravar()
  }

  /* o mesmo para vários títulos de uma vez (ex.: as durações da lista): UMA gravação no fim */
  function atualizarVariosComDetalhes(midias = []) {
    const qv = midias.reduce((itens, m) => completarEntradas(itens, m), queroVer.value)
    const novas = listas.value.map((l) => {
      const itens = midias.reduce((acc, m) => completarEntradas(acc, m), l.itens)
      return itens === l.itens ? l : { ...l, itens }
    })
    const mudouQv = qv !== queroVer.value
    const mudouListas = novas.some((l, i) => l !== listas.value[i])
    if (mudouQv) queroVer.value = qv
    if (mudouListas) listas.value = novas
    if (mudouQv || mudouListas) gravar()
  }

  return {
    queroVer,
    listas,
    estaEmQueroVer,
    alternarQueroVer,
    removerDeQueroVer,
    tirarDoQueroVer,
    devolverAoQueroVer,
    adicionarVariosAoQueroVer,
    listaPorId,
    nomeExiste,
    criarLista,
    renomearLista,
    definirCapaLista,
    completarArteDaCapaLista,
    definirBannerLista,
    alternarPublica,
    uidDono: sinc.uidDono,
    excluirLista,
    estaNaLista,
    alternarNaLista,
    adicionarVariosALista,
    removerDaLista,
    estaEmAlgumaLista,
    atualizarVariosComDetalhes,
    atualizarComDetalhes,
    inicializarFirebase: sinc.inicializar,
    resetarSessaoFirebase: sinc.resetarSessao,
  }
})
