/*
 * Mantém no servidor a lista enxuta do que a pessoa acompanha — `avisosPush/{uid}`, o único
 * documento que a rotina diária lê (functions/notificacoes.js).
 *
 * Só sincroniza quando ESTE aparelho tem os avisos ligados: quem nunca ligou não cria
 * documento nenhum e não custa leitura no servidor. Uma gravação por mudança, agrupada
 * em 1,5 s para acompanhar/pausar várias coisas seguidas não virar várias gravações.
 */
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { inscricaoPush } from '@/utils/avisos'
import { garantirUsuarioFirebase } from '@/services/firebase/base'
import { salvarInscricaoPush, tokenDesteAparelho } from '@/repositorios/notificacoes'
import { esquecerSaindoPush } from '@/services/saindoPush'

let timer = null
let esperaPendente = null

/*
 * Espera `ms` antes de gravar, para acompanhar/pausar várias coisas seguidas virar uma
 * gravação só. Uma chamada nova cancela a anterior — e a anterior precisa TERMINAR (devolvendo
 * false), senão quem a aguardava fica pendurado para sempre.
 */
function aguardarVez(ms) {
  if (esperaPendente) { clearTimeout(timer); esperaPendente(false); esperaPendente = null }
  return new Promise((resolve) => {
    esperaPendente = resolve
    timer = setTimeout(() => { esperaPendente = null; resolve(true) }, ms)
  })
}

export function useAvisosPush() {
  const acompanhamento = useAcompanhamentoStore()
  const config = useConfigStore()

  /* o que a rotina precisa saber: séries acompanhadas, pausadas e dubladores seguidos (utils/avisos.js) */
  const montarLista = () => inscricaoPush(acompanhamento.estado, config.avisos)

  /* `ativo: false` desliga sem apagar: a rotina pula a conta e a lista fica guardada */
  async function sincronizar({ ativo = true } = {}) {
    if (ativo && !tokenDesteAparelho()) return // este aparelho não está ligado
    if (!await aguardarVez(1500)) return // outra chamada mais nova assumiu
    try {
      const usuario = await garantirUsuarioFirebase()
      if (!usuario?.uid) return
      await salvarInscricaoPush(usuario.uid, { ...montarLista(), ativo })
      // ligou agora: os títulos saindo do streaming vão de novo na próxima abertura (stores/avisos.js)
      if (ativo) esquecerSaindoPush()
    } catch (erro) {
      console.error('[Must Watch] Falha ao atualizar os avisos do celular:', erro)
    }
  }

  return { sincronizar, montarLista }
}
