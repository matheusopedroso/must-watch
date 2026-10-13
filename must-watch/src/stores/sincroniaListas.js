/*
 * A sincronização do "Quero ver" e das listas com o Firestore (usada só por stores/listas.js).
 * Não é uma store: recebe os refs do aparelho e cuida do resto —
 *   - ao abrir: as listas do banco valem; conta nova fica com as do aparelho; trocar de conta
 *     não leva as listas da anterior; sair da conta limpa o aparelho (utils/listas.js decisaoAoAbrir);
 *   - cada mudança entra numa FILA (uma gravação por vez, sempre com a cópia daquele momento);
 *     quem grava compara com o que já está no banco e só manda o que mudou (services/firebase/usuario.js).
 */
import { useLocalStorage } from '@vueuse/core'
import { copiaDasListas, decisaoAoAbrir } from '@/utils/listas'
import { firebaseConfigurado, obterUsuarioFirebase, garantirUsuarioFirebase } from '@/services/firebase/base'
import { carregarListasFirebase, salvarListasFirebase } from '@/services/firebase/usuario'

export function criarSincroniaListas({ queroVer, listas, identidade = () => null }) {
  let firebaseUid = null
  let firebaseInicializado = false
  let inicializando = null
  let fila = Promise.resolve()

  // de qual conta Firebase são as listas daqui (para não migrar as de uma conta para outra)
  const uidAssociado = useLocalStorage('mustwatch:listas-uid', '')

  /* depois de cada mudança; antes de abrir o app (ou sem Firebase), não grava */
  function gravar() {
    if (!firebaseConfigurado || !firebaseInicializado) return
    const copia = copiaDasListas(queroVer.value, listas.value)
    fila = fila
      .catch(() => {})
      .then(async () => {
        // salvar numa lista é a ação que faz nascer a conta de visitante
        firebaseUid = firebaseUid || (await garantirUsuarioFirebase())?.uid || null
        if (!firebaseUid) return
        uidAssociado.value = firebaseUid
        await salvarListasFirebase(firebaseUid, copia.queroVer, copia.listas, identidade())
      })
      .catch((erro) => {
        console.error('[Must Watch] Falha ao sincronizar listas no Firestore:', erro)
      })
  }

  async function aoAbrir() {
    const uid = (await obterUsuarioFirebase())?.uid || null
    if (!uid) {
      // saiu da conta: sem sessão, mas havia uma — os dados de quem saiu não ficam à mostra
      if (uidAssociado.value) {
        queroVer.value = []
        listas.value = []
        uidAssociado.value = ''
      }
      return
    }
    firebaseUid = uid
    const remoto = await carregarListasFirebase(uid)
    const decisao = decisaoAoAbrir({ remotoExiste: remoto.existe, uidAssociado: uidAssociado.value, uid })
    if (decisao === 'banco') {
      queroVer.value = remoto.queroVer
      listas.value = remoto.listas
    } else if (decisao === 'limpar') {
      queroVer.value = []
      listas.value = []
    } else {
      await salvarListasFirebase(uid, queroVer.value, listas.value, identidade())
    }
    uidAssociado.value = uid
  }

  async function inicializar(forcar = false) {
    if (forcar) resetarSessao()
    if (firebaseInicializado) return
    if (inicializando) return inicializando
    inicializando = (async () => {
      if (!firebaseConfigurado) {
        firebaseInicializado = true
        return
      }
      try {
        await aoAbrir()
      } catch (erro) {
        console.error('[Must Watch] Falha ao sincronizar listas com o Firebase:', erro)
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

  return { gravar, inicializar, resetarSessao, uidDono: () => firebaseUid, esperarGravacoes: () => fila }
}
