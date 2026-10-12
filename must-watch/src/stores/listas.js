/* "Quero ver" + listas criadas pelo usuário (filmes e séries misturados) */
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { entradaDe } from '@/utils/midia'
import {
  firebaseConfigurado,
  obterUsuarioFirebase,
  garantirUsuarioFirebase,
  carregarListasFirebase,
  salvarListasFirebase,
} from '@/services/firebase'
import { aoFaltarEspaco } from '@/utils/armazenamento'
import { useConfigStore } from './config'
import { useContaStore } from './conta'
import { atingiuLimite, limiteDe, nomeDoPlano } from '@/utils/planos'
import { completarArteDaCapa, definirCapa } from '@/utils/capaLista'

const novoId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/* o nome que vai na cópia pública da lista: o escolhido em "Editar perfil" (vazio = o do Google) */
function identidade() {
  const perfil = useConfigStore().perfil
  const nome = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return nome ? { nome } : null
}

export const useListasStore = defineStore('listas', () => {
  const queroVer = useLocalStorage('mustwatch:quero-ver', [], { onError: aoFaltarEspaco('mustwatch:quero-ver', () => queroVer.value) })
  /* cada lista: { id, nome, criada, publica?, itens: [entradas] }
     publica: a cópia em listasPublicas/{uid}_{id} vai junto em cada gravação (services/firebase/usuario.js) */
  const listas = useLocalStorage('mustwatch:listas', [], { onError: aoFaltarEspaco('mustwatch:listas', () => listas.value) })
  // Guarda qual identidade Firebase é dona do estado local. Isso evita que
  // listas de uma conta sejam migradas para outra ao trocar de conta.
  const uidAssociado = useLocalStorage('mustwatch:listas-uid', '')

  let firebaseUid = null
  let firebaseInicializado = false
  let inicializando = null
  let filaPersistencia = Promise.resolve()

  function snapshotLocal() {
    return {
      queroVer: queroVer.value.map((item) => ({ ...item })),
      listas: listas.value.map((lista) => ({
        ...lista,
        itens: Array.isArray(lista.itens) ? lista.itens.map((item) => ({ ...item })) : [],
      })),
    }
  }

  function enfileirarPersistencia() {
    if (!firebaseConfigurado || !firebaseInicializado) return

    const snapshot = snapshotLocal()
    filaPersistencia = filaPersistencia
      .catch(() => {})
      .then(async () => {
        // salvar numa lista é a ação que faz nascer a conta de visitante
        firebaseUid = firebaseUid || (await garantirUsuarioFirebase())?.uid || null
        if (!firebaseUid) return
        uidAssociado.value = firebaseUid
        await salvarListasFirebase(firebaseUid, snapshot.queroVer, snapshot.listas, identidade())
      })
      .catch((erro) => {
        console.error('[Must Watch] Falha ao sincronizar listas no Firestore:', erro)
      })
  }

  async function inicializarFirebase(forcar = false) {
    if (forcar) {
      firebaseUid = null
      firebaseInicializado = false
      inicializando = null
    }
    if (firebaseInicializado) return
    if (inicializando) return inicializando

    inicializando = (async () => {
      if (!firebaseConfigurado) {
        firebaseInicializado = true
        return
      }

      try {
        const usuario = await obterUsuarioFirebase()
        const uid = usuario?.uid || null
        if (!uid) {
        /* Saiu da conta: sem sessão, mas havia uma antes. Limpa o aparelho para não
           deixar os dados de quem saiu à mostra (era o que acontecia antes, quando sair
           criava uma conta de visitante nova e isso contava como "mudou de conta"). */
          if (uidAssociado.value) {
            queroVer.value = []
            listas.value = []
            uidAssociado.value = ''
          }
          return
        }
        firebaseUid = uid

        const remoto = await carregarListasFirebase(uid)
        const mudouDeConta = Boolean(uidAssociado.value && uidAssociado.value !== uid)

        if (remoto.existe) {
          queroVer.value = remoto.queroVer
          listas.value = remoto.listas
        } else if (mudouDeConta) {
          // Ao entrar em outra conta sem dados remotos, começa limpa em vez de
          // copiar o conteúdo que pertencia à conta anterior.
          queroVer.value = []
          listas.value = []
        } else {
          // Primeira sincronização: mantém o que já existia no localStorage e
          // transforma isso em dados da conta atual.
          await salvarListasFirebase(uid, queroVer.value, listas.value, identidade())
        }

        uidAssociado.value = uid
      } catch (erro) {
        console.error('[Must Watch] Falha ao sincronizar listas com o Firebase:', erro)
      } finally {
        firebaseInicializado = true
      }
    })()

    await inicializando
  }

  /* ── Quero ver ── */
  const chavesQueroVer = computed(() => new Set(queroVer.value.map((i) => i.chave)))
  const estaEmQueroVer = (chave) => chavesQueroVer.value.has(chave)

  /* adiciona ou tira — devolve true se ficou na lista */
  function alternarQueroVer(midia) {
    if (estaEmQueroVer(midia.chave)) {
      queroVer.value = queroVer.value.filter((i) => i.chave !== midia.chave)
      enfileirarPersistencia()
      return false
    }
    queroVer.value = [entradaDe(midia), ...queroVer.value]
    enfileirarPersistencia()
    return true
  }
  function removerDeQueroVer(chave) {
    queroVer.value = queroVer.value.filter((i) => i.chave !== chave)
    enfileirarPersistencia()
  }

  /*
   * Vários de uma vez (importação), já no formato da lista (entradaDe): entram DEPOIS dos que
   * você pôs no app, na ordem recebida; quem já está fica onde está. Uma gravação só.
   * Devolve quantos entraram.
   */
  function adicionarVariosAoQueroVer(entradas) {
    const novas = []
    const vistas = new Set(chavesQueroVer.value)
    for (const e of entradas || []) {
      if (!e?.chave || vistas.has(e.chave)) continue
      vistas.add(e.chave)
      novas.push(e)
    }
    if (!novas.length) return 0
    queroVer.value = [...queroVer.value, ...novas]
    enfileirarPersistencia()
    return novas.length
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
    // teto por plano (utils/planos.js). "Quero ver" não conta: ela é do app, não criada.
    const plano = useContaStore().plano
    if (atingiuLimite(plano, 'listas', listas.value.length)) {
      const teto = limiteDe(plano, 'listas')
      return { erro: `O plano ${nomeDoPlano(plano)} vai até ${teto} listas. Apague uma ou mude de plano para criar mais.` }
    }
    const lista = { id: novoId(), nome: limpo, criada: Date.now(), itens: [] }
    listas.value = [lista, ...listas.value]
    enfileirarPersistencia()
    return { lista }
  }
  function renomearLista(id, nome) {
    const limpo = nome.trim().slice(0, 40)
    if (!limpo) return { erro: 'Escreva um nome para a lista.' }
    if (nomeExiste(limpo, id)) return { erro: 'Você já tem uma lista com esse nome.' }
    listas.value = listas.value.map((l) => (l.id === id ? { ...l, nome: limpo } : l))
    enfileirarPersistencia()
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
    const nova = definirCapa(lista, chave, arte)
    if (nova === lista) return lista.capa || null
    listas.value = listas.value.map((l) => (l.id === id ? nova : l))
    enfileirarPersistencia()
    return nova.capa || null
  }

  /* a arte sem o nome chegou do TMDB depois da escolha (ver ModalCapaLista.vue) */
  function completarArteDaCapaLista(id, chave, arte) {
    const lista = listaPorId(id)
    if (!lista) return
    const nova = completarArteDaCapa(lista, chave, arte)
    if (nova === lista) return
    listas.value = listas.value.map((l) => (l.id === id ? nova : l))
    enfileirarPersistencia()
  }

  /* torna pública (link + Populares) ou volta a privada — devolve o novo estado */
  function alternarPublica(id) {
    const lista = listaPorId(id)
    if (!lista) return false
    const publica = !lista.publica
    listas.value = listas.value.map((l) => (l.id === id ? { ...l, publica } : l))
    enfileirarPersistencia()
    return publica
  }
  const uidDono = () => firebaseUid
  function excluirLista(id) {
    listas.value = listas.value.filter((l) => l.id !== id)
    enfileirarPersistencia()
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
    enfileirarPersistencia()
    return !dentro
  }
  function removerDaLista(id, chave) {
    listas.value = listas.value.map((l) =>
      l.id === id ? { ...l, itens: l.itens.filter((i) => i.chave !== chave) } : l,
    )
    enfileirarPersistencia()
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
    enfileirarPersistencia()
  }

  return {
    queroVer,
    listas,
    estaEmQueroVer,
    alternarQueroVer,
    removerDeQueroVer,
    adicionarVariosAoQueroVer,
    listaPorId,
    nomeExiste,
    criarLista,
    renomearLista,
    definirCapaLista,
    completarArteDaCapaLista,
    alternarPublica,
    uidDono,
    excluirLista,
    estaNaLista,
    alternarNaLista,
    removerDaLista,
    estaEmAlgumaLista,
    atualizarComDetalhes,
    inicializarFirebase,
    resetarSessaoFirebase: () => {
      firebaseUid = null
      firebaseInicializado = false
      inicializando = null
    },
  }
})
