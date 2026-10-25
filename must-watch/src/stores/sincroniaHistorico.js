/*
 * A sincronização do histórico com o Firestore (usada só por stores/historico.js). Não é uma
 * store: recebe os dois refs do aparelho (itens e episódios) e cuida do resto —
 *   - a sessão: uid de quem já tem conta (ao abrir) ou cria a conta de visitante (ao gravar);
 *   - gravar e apagar cada item/episódio; o que falha fica PENDENTE e sobe na próxima abertura
 *     (e não é apagado por lápide de outro aparelho);
 *   - ao abrir: carga completa ou só o que mudou desde a última vez (utils/sincronia.js), e
 *     subir o que o aparelho tem de diferente (utils/historico.js oQueSubir).
 */
import { useLocalStorage } from '@vueuse/core'
import { precisaCargaCompleta, semRemovidosLista, semRemovidosMapa, proximaMarca, comPendente, semPendente } from '@/utils/sincronia'
import { mesclarEpisodios, mesclarHistorico, oQueSubir } from '@/utils/historico'
import { aplicarReacoes } from '@/utils/reacoes'
import { firebaseConfigurado, obterUsuarioFirebase, garantirUsuarioFirebase } from '@/services/firebase/base'
import { registrarPendentes } from '@/services/pendentesSincronia'
import {
  carregarDadosFirebase, carregarResetSincFirebase, salvarHistoricoFirebase, salvarHistoricoEmLoteFirebase, removerHistoricoFirebase,
  salvarEpisodioFirebase, salvarEpisodiosEmLoteFirebase, removerEpisodioFirebase, limparColecaoFirebase,
} from '@/services/firebase/usuario'

const pendentesVazios = () => ({ historico: [], episodios: [] })

// reacoes: { [chaveEpisodio]: 'amei' | … | null } — a reação vai no documento do episódio (utils/reacoes.js)
export function criarSincroniaHistorico({ itens, episodiosVistos, reacoes = { value: {} } }) {
  let firebaseUid = null
  let firebaseInicializado = false
  let inicializando = null

  /*
   *   estadoSinc    { uid, marca, completoEm }: de onde continuar na próxima abertura
   *   uidAssociado  de qual conta são os dados daqui (para limpar ao sair da conta)
   *   pendentes     chaves alteradas aqui que não chegaram ao banco
   */
  const estadoSinc = useLocalStorage('mustwatch:sinc-dados', null)
  const uidAssociado = useLocalStorage('mustwatch:historico-uid', '')
  const pendentes = useLocalStorage('mustwatch:sinc-pendentes', pendentesVazios())

  const marcarPendente = (tipo, chave) => {
    pendentes.value = { ...pendentes.value, [tipo]: comPendente(pendentes.value?.[tipo] || [], chave) }
  }
  const marcarPendentes = (tipo, chaves) => {
    pendentes.value = { ...pendentes.value, [tipo]: chaves.reduce(comPendente, pendentes.value?.[tipo] || []) }
  }
  const limparPendente = (tipo, chave) => {
    if (!(pendentes.value?.[tipo] || []).includes(chave)) return
    pendentes.value = { ...pendentes.value, [tipo]: semPendente(pendentes.value[tipo], chave) }
  }

  /* ── sessão ─────────────────────────────────────────────────────────────────── */

  function lembrarUid(usuario) {
    firebaseUid = usuario?.uid || null
    if (firebaseUid) uidAssociado.value = firebaseUid
    return firebaseUid
  }

  /* Ao ABRIR o app: o uid de quem já tem conta, ou null para quem só está olhando (aí não há
     nada a sincronizar e nenhuma leitura acontece). */
  async function uidExistente() {
    if (!firebaseConfigurado) return null
    if (firebaseUid) return firebaseUid
    try {
      return lembrarUid(await obterUsuarioFirebase())
    } catch (erro) {
      console.error('[Must Watch] Falha ao ler a sessão do Firebase:', erro)
      return null
    }
  }

  /* Só para GRAVAR: é aqui que nasce a conta de visitante de quem ainda não tinha nenhuma
     (ver services/firebase/base.js). Quem só navega não passa por aqui. */
  async function uidParaGravar() {
    if (!firebaseConfigurado) return null
    if (firebaseUid) return firebaseUid
    try {
      return lembrarUid(await garantirUsuarioFirebase())
    } catch (erro) {
      console.error('[Must Watch] Falha ao autenticar no Firebase:', erro)
      return null
    }
  }

  /* ── gravar um a um (o que falha fica pendente) ─────────────────────────────── */

  async function gravar(tipo, chave, acao, rotulo) {
    const uid = await uidParaGravar()
    if (!uid) { marcarPendente(tipo, chave); return }
    try {
      await acao(uid)
      limparPendente(tipo, chave)
    } catch (erro) {
      marcarPendente(tipo, chave)
      console.error(`[Must Watch] Falha ao ${rotulo} no Firestore:`, erro)
    }
  }
  const salvarItem = (item) => gravar('historico', item.chave, (uid) => salvarHistoricoFirebase(uid, item), 'salvar histórico')
  const removerItem = (chave) => gravar('historico', chave, (uid) => removerHistoricoFirebase(uid, chave), 'remover histórico')
  const reacaoDe = (chave) => (chave in (reacoes.value || {}) ? reacoes.value[chave] : undefined)
  const salvarEpisodio = (chave, quando) => gravar('episodios', chave, (uid) => salvarEpisodioFirebase(uid, chave, quando, { reacao: reacaoDe(chave) }), 'salvar episódio')
  const removerEpisodio = (chave) => gravar('episodios', chave, (uid) => removerEpisodioFirebase(uid, chave), 'remover episódio')

  /* importação: tudo em lotes; sem conta ou com erro, tudo fica pendente */
  async function salvarEmLote(lista) {
    const chaves = lista.map((i) => i.chave)
    const uid = await uidParaGravar()
    if (!uid) { marcarPendentes('historico', chaves); return }
    try {
      await salvarHistoricoEmLoteFirebase(uid, lista)
    } catch (erro) {
      marcarPendentes('historico', chaves)
      console.error('[Must Watch] Falha ao salvar a importação no Firestore:', erro)
    }
  }

  /* importação de episódios (Netflix): pares [chave, quando] em lotes; sem conta ou com erro, ficam pendentes */
  async function salvarEpisodiosEmLote(pares) {
    const chaves = pares.map(([chave]) => chave)
    const uid = await uidParaGravar()
    if (!uid) { marcarPendentes('episodios', chaves); return }
    try {
      await salvarEpisodiosEmLoteFirebase(uid, pares)
    } catch (erro) {
      marcarPendentes('episodios', chaves)
      console.error('[Must Watch] Falha ao salvar os episódios importados no Firestore:', erro)
    }
  }

  /* "limpar tudo": a coleção inteira (os outros aparelhos ficam sabendo pelo reset) */
  async function limparRemoto() {
    const uid = await uidParaGravar()
    if (!uid) return
    try {
      await limparColecaoFirebase(uid, 'historico')
    } catch (erro) {
      console.error('[Must Watch] Falha ao limpar histórico no Firestore:', erro)
    }
  }

  /* ── trazer do banco ────────────────────────────────────────────────────────── */

  // completa ou só o que mudou desde a última vez
  async function buscarRemoto(uid) {
    const resetEm = await carregarResetSincFirebase(uid).catch(() => 0)
    const completa = precisaCargaCompleta(estadoSinc.value, uid, resetEm)
    // o histórico foi apagado inteiro em outro aparelho: a cópia daqui também vai embora
    const apagadoEmOutroLugar = estadoSinc.value?.uid === uid && resetEm > Number(estadoSinc.value?.completoEm || 0)
    const remoto = await carregarDadosFirebase(uid, completa ? {} : { desde: estadoSinc.value.marca })
    return { remoto, completa, apagadoEmOutroLugar }
  }

  function registrarSinc(uid, remoto, completa) {
    const anterior = estadoSinc.value?.uid === uid ? estadoSinc.value : null
    estadoSinc.value = {
      uid,
      marca: proximaMarca(completa ? 0 : anterior?.marca, remoto.marca),
      completoEm: completa ? Date.now() : Number(anterior?.completoEm || Date.now()),
    }
  }

  // aplica o que veio do banco no aparelho (lápides tiram, menos o que está pendente; o resto mescla)
  function aplicarRemoto(localHistorico, localEpisodios, remoto) {
    const pend = pendentes.value || pendentesVazios()
    const historicoBase = semRemovidosLista(localHistorico, remoto.removidos?.historico, pend.historico)
    const episodiosBase = semRemovidosMapa(localEpisodios, remoto.removidos?.episodios, pend.episodios)
    itens.value = mesclarHistorico(historicoBase, remoto.historico)
    episodiosVistos.value = mesclarEpisodios(episodiosBase, remoto.episodiosVistos)
    reacoes.value = aplicarReacoes(reacoes.value, remoto, pend.episodios)
    return { historicoBase, episodiosBase }
  }

  // sobe o que ficou pendente (gravação que falhou antes); o que ainda falhar continua pendente
  async function subirPendentes(uid) {
    const pend = pendentes.value || pendentesVazios()
    const porChave = new Map(itens.value.map((i) => [i.chave, i]))
    for (const chave of [...(pend.historico || [])]) {
      try {
        const item = porChave.get(chave)
        if (item) await salvarHistoricoFirebase(uid, item)
        else await removerHistoricoFirebase(uid, chave)
        limparPendente('historico', chave)
      } catch { /* tenta de novo na próxima abertura */ }
    }
    for (const chave of [...(pend.episodios || [])]) {
      try {
        const quando = episodiosVistos.value[chave]
        if (quando) await salvarEpisodioFirebase(uid, chave, quando, { reacao: reacaoDe(chave) })
        else await removerEpisodioFirebase(uid, chave)
        limparPendente('episodios', chave)
      } catch { /* tenta de novo na próxima abertura */ }
    }
  }

  /* a conexão voltou (services/pendentesSincronia.js): sobe agora o que ficou pendente → quantos subiram */
  async function subirAgora() {
    const contar = () => (pendentes.value?.historico?.length || 0) + (pendentes.value?.episodios?.length || 0)
    const antes = contar()
    if (!antes || !firebaseInicializado) return 0
    const uid = await uidParaGravar()
    if (!uid) return 0
    await subirPendentes(uid)
    return antes - contar()
  }
  registrarPendentes('historico', subirAgora)

  /* depois da sincronização do Trakt: só o que mudou (o Trakt grava com `sinc`) */
  async function recarregar() {
    if (!firebaseConfigurado) return false
    const uid = await uidParaGravar()
    if (!uid) return false
    try {
      const { remoto, completa } = await buscarRemoto(uid)
      aplicarRemoto(itens.value, episodiosVistos.value, remoto)
      registrarSinc(uid, remoto, completa)
      return true
    } catch (erro) {
      console.error('[Must Watch] Falha ao recarregar os dados do Firebase:', erro)
      return false
    }
  }

  /* saiu da conta: sem sessão, mas havia uma antes — limpa o aparelho (os dados de quem saiu
     não ficam à mostra) */
  function esquecerConta() {
    itens.value = []
    episodiosVistos.value = {}
    reacoes.value = {}
    estadoSinc.value = null
    pendentes.value = pendentesVazios()
    uidAssociado.value = ''
  }

  async function sincronizarAoAbrir() {
    const uid = await uidExistente()
    if (!uid) {
      if (uidAssociado.value || estadoSinc.value?.uid) esquecerConta()
      return
    }
    // guarda o estado local antes da mesclagem, para subir só o que realmente mudou
    const { remoto, completa, apagadoEmOutroLugar } = await buscarRemoto(uid)
    const localHistoricoBruto = apagadoEmOutroLugar ? [] : itens.value.map((item) => ({ ...item }))
    const localEpisodiosBruto = { ...episodiosVistos.value }
    const { historicoBase, episodiosBase } = aplicarRemoto(localHistoricoBruto, localEpisodiosBruto, remoto)
    registrarSinc(uid, remoto, completa)

    // incremental: o banco já tem tudo o que foi gravado daqui, menos os pendentes
    if (completa) {
      const subir = oQueSubir(historicoBase, episodiosBase, remoto)
      await Promise.all([
        ...subir.historico.map((item) => salvarHistoricoFirebase(uid, item)),
        ...subir.episodios.map(([chave, quando]) => salvarEpisodioFirebase(uid, chave, quando)),
      ])
    }
    await subirPendentes(uid)
  }

  async function inicializar(forcar = false) {
    if (forcar) resetarSessao()
    if (firebaseInicializado) return
    if (inicializando) return inicializando
    inicializando = (async () => {
      if (!firebaseConfigurado) {
        console.warn('[Must Watch] Firebase não está configurado. Usando somente localStorage.')
        firebaseInicializado = true
        return
      }
      try {
        await sincronizarAoAbrir()
      } catch (erro) {
        console.error('[Must Watch] Falha ao sincronizar com o Firebase:', erro)
      } finally {
        firebaseInicializado = true
      }
    })()
    await inicializando
  }

  function resetarSessao() {
    firebaseUid = null
    firebaseInicializado = false
    inicializando = null
  }

  return { salvarItem, removerItem, salvarEpisodio, removerEpisodio, salvarEmLote, salvarEpisodiosEmLote, limparRemoto, inicializar, recarregar, resetarSessao }
}
