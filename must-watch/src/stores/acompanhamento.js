/*
 * Séries pausadas e títulos acompanhados — acompanham a conta (1 documento no Firestore).
 *   pausadas:     { "serie:1": { titulo, id, poster, ano, em } }  série pausada não aparece no
 *                 Continuar Assistindo nem em "Suas estreias", até retomar; listada na aba
 *                 "Pausadas" de Listas (as antigas, só com título, buscam o pôster no TMDB)
 *   acompanhando: { "filme:2": { tipo, id, titulo, poster, em } }  aparece em "Suas estreias" com a
 *                 data de lançamento (ou do próximo episódio), mesmo antes de sair
 *                 temporada: { "serie:2:t5": { tipo: 'temporada', id, temporada: 5, titulo, poster, em } }
 *                 — só aquela temporada (a data do 1º episódio, se confirmada), não a série inteira
 *                 dublador: { "dublador:7339": { tipo: 'dublador', id: '7339', nome, foto, em } } — título
 *                 novo com a voz dele vira aviso (utils/avisos.js novasDublagens); fica fora de
 *                 listaAcompanhando(), que é só de títulos
 * Neste aparelho fica no localStorage (abre na hora); na conta, 1 leitura ao abrir e 1 gravação
 * por mudança (agrupadas em 600 ms). Mesmo padrão do stores/config.js.
 */
import { defineStore } from 'pinia'
import { chaveTemporada } from '@/utils/inicio'
import { inscricaoPush } from '@/utils/avisos'
import { useLocalStorage } from '@vueuse/core'
import { firebaseConfigurado, obterUsuarioFirebase, garantirUsuarioFirebase } from '@/services/firebase/base'
import { tokenDesteAparelho } from '@/utils/tokenPush'
import { carregarAcompanhamentoFirebase, salvarAcompanhamentoFirebase } from '@/services/firebase/usuario'
import { registrarPendentes } from '@/services/pendentesSincronia'

const vazio = () => ({ pausadas: {}, acompanhando: {} })

export const useAcompanhamentoStore = defineStore('acompanhamento', () => {
  const estado = useLocalStorage('mustwatch:acompanhamento', vazio(), { mergeDefaults: true })
  const uidAssociado = useLocalStorage('mustwatch:acompanhamento-uid', '')
  // houve mudança aqui que ainda não chegou ao banco (sem internet): ao abrir, o aparelho vale,
  // e sobe quando a conexão volta (services/pendentesSincronia.js)
  const pendente = useLocalStorage('mustwatch:acompanhamento-pendente', false)
  let versao = 0
  let uid = null
  let pronto = false
  let inicializando = null
  let timer = null

  function persistir() {
    if (!firebaseConfigurado || !pronto) return
    clearTimeout(timer)
    const minha = ++versao
    pendente.value = true
    timer = setTimeout(async () => {
      try {
        // acompanhar/pausar é a ação que faz nascer a conta de visitante
        uid = uid || (await garantirUsuarioFirebase())?.uid || null
        if (!uid) return
        uidAssociado.value = uid
        await salvarAcompanhamentoFirebase(uid, estado.value)
        if (minha === versao) pendente.value = false
        // com os avisos do celular ligados, o servidor precisa da lista nova
        if (tokenDesteAparelho()) await avisarServidorDoPush(uid)
      } catch (erro) {
        console.error('[Must Watch] Falha ao salvar pausas/acompanhados:', erro)
      }
    }, 600)
  }

  // a conexão voltou: sobe o estado de agora (o que mudou offline vai junto)
  registrarPendentes('acompanhamento', async () => {
    if (!firebaseConfigurado || !pronto || !pendente.value) return 0
    uid = uid || (await garantirUsuarioFirebase())?.uid || null
    if (!uid) return 0
    await salvarAcompanhamentoFirebase(uid, estado.value)
    pendente.value = false
    if (tokenDesteAparelho()) await avisarServidorDoPush(uid)
    return 1
  })

  async function inicializarFirebase(forcar = false) {
    if (forcar) { uid = null; pronto = false; inicializando = null }
    if (pronto) return
    if (inicializando) return inicializando
    inicializando = (async () => {
      if (!firebaseConfigurado) { pronto = true; return }
      try {
        const usuario = await obterUsuarioFirebase()
        if (!usuario?.uid) {
        /* Saiu da conta: sem sessão, mas havia uma antes. Limpa o aparelho para não
           deixar os dados de quem saiu à mostra (era o que acontecia antes, quando sair
           criava uma conta de visitante nova e isso contava como "mudou de conta"). */
          if (uidAssociado.value) {
            estado.value = vazio()
            uidAssociado.value = ''
            pendente.value = false
          }
          return
        }
        uid = usuario.uid
        const remoto = await carregarAcompanhamentoFirebase(uid)
        const mudouDeConta = Boolean(uidAssociado.value && uidAssociado.value !== uid)
        if (pendente.value && !mudouDeConta && uidAssociado.value === uid) {
          // mudou aqui sem internet: o aparelho vale (o banco ficou com a versão de antes)
          await salvarAcompanhamentoFirebase(uid, estado.value)
          pendente.value = false
          if (tokenDesteAparelho()) await avisarServidorDoPush(uid)
        } else if (remoto) {
          estado.value = { pausadas: remoto.pausadas || {}, acompanhando: remoto.acompanhando || {} }
        } else if (mudouDeConta) {
          estado.value = vazio()
        } else if (Object.keys(estado.value.pausadas).length || Object.keys(estado.value.acompanhando).length) {
          await salvarAcompanhamentoFirebase(uid, estado.value)
        // com os avisos do celular ligados, o servidor precisa da lista nova
        if (tokenDesteAparelho()) await avisarServidorDoPush(uid) // primeira vez: leva o que já estava no aparelho
        }
        uidAssociado.value = uid
      } catch (erro) {
        console.error('[Must Watch] Falha ao carregar pausas/acompanhados:', erro)
      } finally {
        pronto = true
      }
    })()
    return inicializando
  }

  /* lista enxuta para a rotina diária de avisos (functions/notificacoes.js) */
  async function avisarServidorDoPush(uidAtual) {
    try {
      const { salvarInscricaoPush } = await import('@/services/firebase/notificacoes.js')
      await salvarInscricaoPush(uidAtual, inscricaoPush(estado.value, tiposDeAviso()))
    } catch (erro) {
      console.error('[Must Watch] Falha ao atualizar os avisos do celular:', erro)
    }
  }
  // lido do localStorage para o store não depender do store de configurações
  function tiposDeAviso() {
    try { return JSON.parse(localStorage.getItem('mustwatch:avisos-tipos') || '{}') } catch { return {} }
  }

  /* ── pausar série ── */
  const estaPausada = (chave) => Boolean(estado.value.pausadas[chave])
  function alternarPausa(midia) {
    const pausadas = { ...estado.value.pausadas }
    const pausar = !pausadas[midia.chave]
    if (pausar) {
      pausadas[midia.chave] = {
        titulo: String(midia.titulo || '').slice(0, 200),
        id: Number(midia.id) || Number(String(midia.chave).split(':')[1]) || null,
        poster: midia.poster || null,
        ano: midia.ano || null,
        em: Date.now(),
      }
    }
    else delete pausadas[midia.chave]
    estado.value = { ...estado.value, pausadas }
    persistir()
    return pausar
  }

  // aba "Pausadas" (Listas): mais recentes primeiro; id sai da chave nas pausas antigas
  const listaPausadas = () => Object.entries(estado.value.pausadas)
    .map(([chave, p]) => ({ ...p, chave, tipo: 'serie', id: p.id || Number(chave.split(':')[1]) || null }))
    .sort((a, b) => (b.em || 0) - (a.em || 0))
  // pôster achado no TMDB para uma pausa antiga: guarda só no aparelho (sem gravação extra na
  // conta; vai junto na próxima mudança)
  function completarPosterPausada(chave, poster) {
    const atual = estado.value.pausadas[chave]
    if (!atual || atual.poster || !poster) return
    estado.value = { ...estado.value, pausadas: { ...estado.value.pausadas, [chave]: { ...atual, poster } } }
  }

  /* ── acompanhar título ── */
  const estaAcompanhando = (chave) => Boolean(estado.value.acompanhando[chave])
  const listaAcompanhando = () => Object.entries(estado.value.acompanhando)
    .filter(([, a]) => a.tipo !== 'dublador')
    .map(([chave, a]) => ({ chave, ...a }))
  function alternarAcompanhar(midia) {
    const acompanhando = { ...estado.value.acompanhando }
    const seguir = !acompanhando[midia.chave]
    if (seguir) {
      acompanhando[midia.chave] = {
        tipo: midia.tipo === 'serie' ? 'serie' : 'filme',
        id: Number(midia.id),
        titulo: String(midia.titulo || '').slice(0, 200),
        poster: midia.poster || null,
        em: Date.now(),
      }
    } else delete acompanhando[midia.chave]
    estado.value = { ...estado.value, acompanhando }
    persistir()
    return seguir
  }

  /* ── acompanhar só uma temporada ── */
  const estaAcompanhandoTemporada = (serieId, numero) => Boolean(estado.value.acompanhando[chaveTemporada(serieId, numero)])
  // alguma coisa da série (ela inteira ou uma temporada): acende o sininho
  const acompanhaAlgoDaSerie = (serieId) => Object.keys(estado.value.acompanhando)
    .some((c) => c === `serie:${serieId}` || c.startsWith(`serie:${serieId}:t`))
  function alternarAcompanharTemporada(serie, numero) {
    const chave = chaveTemporada(serie.id, numero)
    const acompanhando = { ...estado.value.acompanhando }
    const seguir = !acompanhando[chave]
    if (seguir) {
      acompanhando[chave] = {
        tipo: 'temporada', id: Number(serie.id), temporada: Number(numero),
        titulo: String(serie.titulo || '').slice(0, 200), poster: serie.poster || null, em: Date.now(),
      }
    } else delete acompanhando[chave]
    estado.value = { ...estado.value, acompanhando }
    persistir()
    return seguir
  }

  /* ── seguir dublador ── */
  const chaveDublador = (id) => `dublador:${id}`
  const estaSeguindoDublador = (id) => Boolean(estado.value.acompanhando[chaveDublador(id)])
  const listaDubladoresSeguidos = () => Object.values(estado.value.acompanhando).filter((a) => a.tipo === 'dublador')
  /* pessoa: { id, nome, foto } — devolve true se passou a seguir */
  function alternarSeguirDublador(pessoa) {
    const chave = chaveDublador(pessoa.id)
    const acompanhando = { ...estado.value.acompanhando }
    const seguir = !acompanhando[chave]
    if (seguir) {
      acompanhando[chave] = {
        tipo: 'dublador', id: String(pessoa.id),
        nome: String(pessoa.nome || '').slice(0, 120), foto: pessoa.foto || null, em: Date.now(),
      }
    } else delete acompanhando[chave]
    estado.value = { ...estado.value, acompanhando }
    persistir()
    return seguir
  }

  return {
    estaSeguindoDublador, listaDubladoresSeguidos, alternarSeguirDublador,
    estado, estaPausada, alternarPausa, listaPausadas, completarPosterPausada, estaAcompanhando, listaAcompanhando, alternarAcompanhar,
    estaAcompanhandoTemporada, acompanhaAlgoDaSerie, alternarAcompanharTemporada,
    inicializarFirebase,
    resetarSessaoFirebase: () => { uid = null; pronto = false; inicializando = null },
  }
})
