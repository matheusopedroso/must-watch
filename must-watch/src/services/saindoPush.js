/*
 * Aviso no celular do ÚLTIMO DIA no streaming: o aparelho manda para avisosPush/{uid}.saindo os
 * títulos das listas que saem nos próximos 30 dias (utils/saindoDoStreaming.js → listaParaPush) e
 * a rotina diária (functions/notificacoes.js) avisa no dia. O cruzamento continua no aparelho: o
 * servidor só fica sabendo dos títulos que estão saindo, não das listas inteiras.
 *
 * Só com os avisos do celular ligados NESTE aparelho, e 1 gravação só quando a lista muda (a
 * última enviada fica anotada aqui, por conta): o índice muda uma vez por semana.
 */
import { tokenDesteAparelho } from '@/utils/tokenPush'
import { garantirUsuarioFirebase } from '@/services/firebase/base'

const CHAVE = 'mustwatch:saindo-push'
const ler = () => { try { return localStorage.getItem(CHAVE) || '' } catch { return '' } }
const anotar = (v) => { try { v ? localStorage.setItem(CHAVE, v) : localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ } }

/* os avisos do celular acabaram de ser ligados (ou a conta mudou): a próxima lista vai de novo */
export const esquecerSaindoPush = () => anotar('')

let timer = null
export function sincronizarSaindoPush(lista = []) {
  if (!tokenDesteAparelho()) return
  clearTimeout(timer)
  // várias mudanças seguidas nas listas viram uma gravação só
  timer = setTimeout(async () => {
    try {
      const usuario = await garantirUsuarioFirebase()
      if (!usuario?.uid) return
      const assinatura = `${usuario.uid}|${JSON.stringify(lista)}`
      if (ler() === assinatura) return
      const { salvarSaindoPush } = await import('@/repositorios/notificacoes')
      await salvarSaindoPush(usuario.uid, lista)
      anotar(assinatura)
    } catch (erro) {
      console.error('[Must Watch] Falha ao atualizar os títulos saindo do streaming:', erro)
    }
  }, 2000)
}
